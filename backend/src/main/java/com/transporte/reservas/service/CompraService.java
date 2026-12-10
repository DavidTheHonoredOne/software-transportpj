package com.transporte.reservas.service;

import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.Silla;
import com.transporte.logistica.dto.ViajeResumenResponse;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import com.transporte.pagos.domain.Pago;
import com.transporte.pagos.domain.TipoPago;
import com.transporte.pagos.gateway.AdaptadorPasarela;
import com.transporte.pagos.gateway.ResultadoPasarela;
import com.transporte.pagos.repository.PagoRepository;
import com.transporte.reservas.domain.Cancelacion;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.domain.EstadoTiquete;
import com.transporte.reservas.domain.Tiquete;
import com.transporte.reservas.dto.CompraResponse;
import com.transporte.reservas.dto.CotizacionReembolsoResponse;
import com.transporte.reservas.dto.PasajeroDto;
import com.transporte.reservas.dto.ReembolsoResumenDto;
import com.transporte.reservas.dto.TiqueteResponse;
import com.transporte.reservas.repository.CancelacionRepository;
import com.transporte.reservas.repository.CompraRepository;
import com.transporte.reservas.repository.TiqueteRepository;
import com.transporte.usuarios.security.UsuarioAutenticado;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CompraService {

    private static final Set<String> FILTROS_VALIDOS = Set.of("proximos", "pasados", "cancelados");

    private final CompraRepository compraRepository;
    private final TiqueteRepository tiqueteRepository;
    private final CancelacionRepository cancelacionRepository;
    private final SillaRepository sillaRepository;
    private final PagoRepository pagoRepository;
    private final AdaptadorPasarela adaptadorPasarela;
    private final ExpiracionReservasService expiracionReservasService;

    public CompraService(
            CompraRepository compraRepository,
            TiqueteRepository tiqueteRepository,
            CancelacionRepository cancelacionRepository,
            SillaRepository sillaRepository,
            PagoRepository pagoRepository,
            AdaptadorPasarela adaptadorPasarela,
            ExpiracionReservasService expiracionReservasService
    ) {
        this.compraRepository = compraRepository;
        this.tiqueteRepository = tiqueteRepository;
        this.cancelacionRepository = cancelacionRepository;
        this.sillaRepository = sillaRepository;
        this.pagoRepository = pagoRepository;
        this.adaptadorPasarela = adaptadorPasarela;
        this.expiracionReservasService = expiracionReservasService;
    }

    @Transactional(readOnly = true)
    public List<CompraResponse> listarCompras(String filtro, UsuarioAutenticado auth) {
        if (filtro == null || !FILTROS_VALIDOS.contains(filtro)) {
            throw ApiException.badRequest(
                    "Filtro no válido.",
                    Map.of("filtro", "Usa proximos, pasados o cancelados.")
            );
        }

        expiracionReservasService.liberarReservasExpiradas();

        OffsetDateTime ahora = FechaColombia.ahora();
        List<Compra> compras;
        if ("cancelados".equals(filtro)) {
            compras = compraRepository.findDetalleByUsuarioAndEstado(auth.idUsuario(), EstadoCompra.CANCELADA)
                    .stream()
                    .sorted(Comparator.comparing(
                            Compra::getCanceladaEn,
                            Comparator.nullsLast(Comparator.reverseOrder())
                    ))
                    .toList();
        } else {
            List<Compra> confirmadas = compraRepository.findDetalleByUsuarioAndEstado(
                    auth.idUsuario(), EstadoCompra.CONFIRMADA);
            if ("proximos".equals(filtro)) {
                compras = confirmadas.stream()
                        .filter(c -> c.getViaje().getFechaSalida().isAfter(ahora))
                        .sorted(Comparator.comparing(c -> c.getViaje().getFechaSalida()))
                        .toList();
            } else {
                compras = confirmadas.stream()
                        .filter(c -> !c.getViaje().getFechaSalida().isAfter(ahora))
                        .sorted(Comparator.comparing(
                                (Compra c) -> c.getViaje().getFechaSalida()
                        ).reversed())
                        .toList();
            }
        }

        if (compras.isEmpty()) {
            return List.of();
        }

        List<Integer> idsCompra = compras.stream().map(Compra::getIdCompra).toList();
        Map<Integer, List<Tiquete>> tiquetesPorCompra = tiqueteRepository
                .findByCompraIdCompraInAndEstadoInOrderBySillaNumSillaAsc(
                        idsCompra,
                        EnumSet.of(EstadoTiquete.PAGADO, EstadoTiquete.CANCELADO)
                )
                .stream()
                .collect(Collectors.groupingBy(t -> t.getCompra().getIdCompra()));

        Map<Integer, MetodoPago> metodoPorCompra = pagoRepository
                .findByCompraIdCompraInAndTipoAndEstado(idsCompra, TipoPago.COBRO, EstadoPago.APROBADO)
                .stream()
                .collect(Collectors.toMap(
                        p -> p.getCompra().getIdCompra(),
                        Pago::getMetodo,
                        (a, b) -> b
                ));

        Map<Integer, List<Cancelacion>> cancelacionesPorCompra = "cancelados".equals(filtro)
                ? cancelacionRepository.findByCompraIdIn(idsCompra).stream()
                        .collect(Collectors.groupingBy(c -> c.getTiquete().getCompra().getIdCompra()))
                : Map.of();

        return compras.stream()
                .map(c -> mapearCompra(
                        c,
                        tiquetesPorCompra.getOrDefault(c.getIdCompra(), List.of()),
                        metodoPorCompra.getOrDefault(c.getIdCompra(), MetodoPago.TARJETA),
                        cancelacionesPorCompra.getOrDefault(c.getIdCompra(), List.of())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public CompraResponse obtenerCompra(String idTexto, UsuarioAutenticado auth) {
        Compra compra = resolverCompraDelUsuario(idTexto, auth);
        expiracionReservasService.liberarReservasExpiradasPorViaje(compra.getViaje().getIdViaje());
        Compra actualizada = compraRepository.findDetalleByIdCompra(compra.getIdCompra())
                .orElse(compra);
        return construirCompraResponse(actualizada);
    }

    @Transactional(readOnly = true)
    public CotizacionReembolsoResponse cotizarReembolso(String idTexto, UsuarioAutenticado auth) {
        Compra compra = resolverCompraDelUsuario(idTexto, auth);
        CalculoReembolso calculo = calcularReembolso(compra, FechaColombia.ahora());
        return new CotizacionReembolsoResponse(
                calculo.pagado(),
                calculo.porcentaje(),
                calculo.valorTotal(),
                calculo.minutosParaSalida()
        );
    }

    @Transactional
    public CompraResponse cancelarCompra(String idTexto, UsuarioAutenticado auth) {
        Compra compra = resolverCompraDelUsuarioForUpdate(idTexto, auth);

        OffsetDateTime ahora = FechaColombia.ahora();
        CalculoReembolso calculo = calcularReembolso(compra, ahora);

        List<Tiquete> tiquetes = tiqueteRepository.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                compra.getIdCompra(), List.of(EstadoTiquete.PAGADO));

        Pago cobroOriginal = pagoRepository
                .findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                        compra.getIdCompra(), TipoPago.COBRO, EstadoPago.APROBADO)
                .orElse(null);

        MetodoPago metodoOriginal = cobroOriginal != null ? cobroOriginal.getMetodo() : MetodoPago.TARJETA;
        String refOriginal = cobroOriginal != null ? cobroOriginal.getRefPasarela() : null;

        Pago pagoReembolso = null;
        if (calculo.valorTotal() > 0) {
            ResultadoPasarela resultado = adaptadorPasarela.reembolsar(
                    refOriginal, FechaColombia.dePesos(calculo.valorTotal()));
            if (resultado == null || resultado.estado() != EstadoPago.APROBADO) {
                throw ApiException.conflict(
                        "REEMBOLSO_NO_DISPONIBLE",
                        "No fue posible procesar el reembolso en la pasarela."
                );
            }

            Pago reembolso = new Pago();
            reembolso.setCompra(compra);
            reembolso.setTipo(TipoPago.REEMBOLSO);
            reembolso.setMetodo(metodoOriginal);
            reembolso.setValor(FechaColombia.dePesos(calculo.valorTotal()));
            reembolso.setEstado(resultado.estado());
            reembolso.setRefPasarela(resultado.referencia());
            reembolso.setMensaje(resultado.mensaje());
            reembolso.setFechaHora(ahora);
            pagoReembolso = pagoRepository.saveAndFlush(reembolso);
        }

        List<Silla> sillasLiberadas = new ArrayList<>(tiquetes.size());
        List<Cancelacion> cancelaciones = new ArrayList<>(tiquetes.size());
        long acumuladoReembolso = 0L;

        for (int i = 0; i < tiquetes.size(); i++) {
            Tiquete tiquete = tiquetes.get(i);
            tiquete.setEstado(EstadoTiquete.CANCELADO);

            Silla silla = tiquete.getSilla();
            silla.setEstado(EstadoSilla.LIBRE);
            sillasLiberadas.add(silla);

            long valorTiquete;
            if (calculo.porcentaje() == 0) {
                valorTiquete = 0L;
            } else if (i == tiquetes.size() - 1) {
                valorTiquete = calculo.valorTotal() - acumuladoReembolso;
            } else {
                long pagadoTiquete = FechaColombia.aPesos(tiquete.getValor());
                valorTiquete = Math.round((pagadoTiquete * (double) calculo.porcentaje()) / 100.0);
                acumuladoReembolso += valorTiquete;
            }

            Cancelacion cancelacion = new Cancelacion();
            cancelacion.setTiquete(tiquete);
            cancelacion.setPago(pagoReembolso);
            cancelacion.setFechaHora(ahora);
            cancelacion.setHorasAnticipacion(calculo.horasAnticipacion());
            cancelacion.setPorcentajeReembolso(calculo.porcentaje());
            cancelacion.setValorReembolsado(FechaColombia.dePesos(valorTiquete));
            cancelaciones.add(cancelacion);
        }

        if (!tiquetes.isEmpty()) {
            tiqueteRepository.saveAll(tiquetes);
            tiqueteRepository.flush();
        }
        if (!sillasLiberadas.isEmpty()) {
            sillaRepository.saveAll(sillasLiberadas);
            sillaRepository.flush();
        }
        if (!cancelaciones.isEmpty()) {
            cancelacionRepository.saveAll(cancelaciones);
            cancelacionRepository.flush();
        }

        compra.setEstado(EstadoCompra.CANCELADA);
        compra.setCanceladaEn(ahora);
        compraRepository.saveAndFlush(compra);

        expiracionReservasService.sincronizarSillasLibres(compra.getViaje().getIdViaje());

        Compra actualizada = compraRepository.findDetalleByIdCompra(compra.getIdCompra())
                .orElse(compra);
        return construirCompraResponse(actualizada);
    }

    private Compra resolverCompraDelUsuario(String idTexto, UsuarioAutenticado auth) {
        if (idTexto == null || idTexto.trim().isEmpty()) {
            throw ApiException.notFound("La compra no existe.");
        }
        String clave = idTexto.trim();
        String claveUpper = clave.toUpperCase(Locale.ROOT);
        Optional<Compra> encontrada = compraRepository.findDetalleByCodigoCompra(claveUpper);
        if (encontrada.isEmpty()) {
            String parteNumerica = claveUpper.startsWith("TR-") ? claveUpper.substring(3) : clave;
            try {
                Integer idNumerico = Integer.valueOf(parteNumerica);
                encontrada = compraRepository.findDetalleByIdCompra(idNumerico);
            } catch (NumberFormatException ignored) {
                // Seguirá hacia 404
            }
        }

        Compra compra = encontrada
                .filter(c -> c.getEstado() == EstadoCompra.CONFIRMADA || c.getEstado() == EstadoCompra.CANCELADA)
                .orElseThrow(() -> ApiException.notFound("La compra no existe."));

        if (!compra.getUsuario().getIdUsuario().equals(auth.idUsuario())) {
            throw ApiException.forbidden("Esta compra es de otra cuenta.");
        }
        return compra;
    }

    /**
     * Adquiere bloqueo pesimista {@code FOR UPDATE} como primera lectura de la transacción para evitar
     * lecturas obsoletas desde la caché L1 de Hibernate ante cancelaciones concurrentes.
     */
    private Compra resolverCompraDelUsuarioForUpdate(String idTexto, UsuarioAutenticado auth) {
        if (idTexto == null || idTexto.trim().isEmpty()) {
            throw ApiException.notFound("La compra no existe.");
        }
        String clave = idTexto.trim();
        String claveUpper = clave.toUpperCase(Locale.ROOT);
        Optional<Compra> encontrada = compraRepository.findByCodigoCompraForUpdate(claveUpper);
        if (encontrada.isEmpty()) {
            String parteNumerica = claveUpper.startsWith("TR-") ? claveUpper.substring(3) : clave;
            try {
                Integer idNumerico = Integer.valueOf(parteNumerica);
                encontrada = compraRepository.findByIdForUpdate(idNumerico);
            } catch (NumberFormatException ignored) {
                // Seguirá hacia 404
            }
        }

        Compra compra = encontrada
                .filter(c -> c.getEstado() == EstadoCompra.CONFIRMADA || c.getEstado() == EstadoCompra.CANCELADA)
                .orElseThrow(() -> ApiException.notFound("La compra no existe."));

        if (!compra.getUsuario().getIdUsuario().equals(auth.idUsuario())) {
            throw ApiException.forbidden("Esta compra es de otra cuenta.");
        }
        return compra;
    }

    private CompraResponse construirCompraResponse(Compra compra) {
        List<Tiquete> tiquetes = tiqueteRepository.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                compra.getIdCompra(),
                EnumSet.of(EstadoTiquete.PAGADO, EstadoTiquete.CANCELADO)
        );
        MetodoPago metodo = pagoRepository
                .findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                        compra.getIdCompra(), TipoPago.COBRO, EstadoPago.APROBADO)
                .map(Pago::getMetodo)
                .orElse(MetodoPago.TARJETA);
        List<Cancelacion> cancelaciones = compra.getEstado() == EstadoCompra.CANCELADA
                ? cancelacionRepository.findByCompraId(compra.getIdCompra())
                : List.of();
        return mapearCompra(compra, tiquetes, metodo, cancelaciones);
    }

    private CompraResponse mapearCompra(
            Compra compra,
            List<Tiquete> tiquetes,
            MetodoPago metodo,
            List<Cancelacion> cancelaciones
    ) {
        String idPublico = compra.getCodigoCompra() != null
                ? compra.getCodigoCompra()
                : "TR-" + String.format("%06d", compra.getIdCompra());

        List<TiqueteResponse> tiquetesResp = tiquetes.stream()
                .map(t -> new TiqueteResponse(
                        idPublico + "-" + t.getSilla().getNumSilla(),
                        t.getCodigo(),
                        t.getSilla().getNumSilla(),
                        new PasajeroDto(
                                t.getNombrePasajero() != null ? t.getNombrePasajero() : "",
                                t.getDocumentoPasajero() != null ? t.getDocumentoPasajero() : ""
                        )
                ))
                .toList();

        String estadoTexto = compra.getEstado() == EstadoCompra.CANCELADA ? "cancelada" : "activa";
        ReembolsoResumenDto reembolsoDto = null;
        if (compra.getEstado() == EstadoCompra.CANCELADA && !cancelaciones.isEmpty()) {
            int porcentaje = cancelaciones.get(0).getPorcentajeReembolso();
            long valorTotal = cancelaciones.stream()
                    .mapToLong(c -> FechaColombia.aPesos(c.getValorReembolsado()))
                    .sum();
            reembolsoDto = new ReembolsoResumenDto(porcentaje, valorTotal);
        }

        return new CompraResponse(
                idPublico,
                ViajeResumenResponse.from(compra.getViaje()),
                tiquetesResp,
                FechaColombia.aPesos(compra.getTotal()),
                metodo.name().toLowerCase(),
                FechaColombia.toIso(compra.getFechaHora()),
                estadoTexto,
                FechaColombia.toIso(compra.getCanceladaEn()),
                reembolsoDto
        );
    }

    private CalculoReembolso calcularReembolso(Compra compra, OffsetDateTime ahora) {
        if (compra.getEstado() == EstadoCompra.CANCELADA) {
            throw ApiException.conflict("NO_CANCELABLE", "Esta compra ya estaba cancelada.");
        }
        long minutosParaSalida = ChronoUnit.MINUTES.between(ahora, compra.getViaje().getFechaSalida());
        if (minutosParaSalida <= 0) {
            throw ApiException.conflict(
                    "NO_CANCELABLE",
                    "El bus ya salió; esta compra no se puede cancelar."
            );
        }

        BigDecimal horasAnticipacion = BigDecimal.valueOf(minutosParaSalida)
                .divide(BigDecimal.valueOf(60), 2, RoundingMode.DOWN);
        int porcentaje;
        if (horasAnticipacion.compareTo(BigDecimal.valueOf(24)) > 0) {
            porcentaje = 90;
        } else if (horasAnticipacion.compareTo(BigDecimal.valueOf(2)) >= 0) {
            porcentaje = 50;
        } else {
            porcentaje = 0;
        }

        long pagado = FechaColombia.aPesos(compra.getTotal());
        long valorTotal = Math.round((pagado * (double) porcentaje) / 100.0);
        return new CalculoReembolso(pagado, porcentaje, valorTotal, minutosParaSalida, horasAnticipacion);
    }

    private record CalculoReembolso(
            long pagado,
            int porcentaje,
            long valorTotal,
            long minutosParaSalida,
            BigDecimal horasAnticipacion
    ) {
    }
}
