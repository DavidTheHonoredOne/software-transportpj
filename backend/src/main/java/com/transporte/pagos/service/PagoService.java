package com.transporte.pagos.service;

import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import com.transporte.pagos.domain.Pago;
import com.transporte.pagos.domain.TipoPago;
import com.transporte.pagos.dto.CancelarPagoPendienteResponse;
import com.transporte.pagos.dto.PagoPendienteResponse;
import com.transporte.pagos.dto.PagoRequest;
import com.transporte.pagos.dto.PagoResponse;
import com.transporte.pagos.dto.PasajeroPagoRequest;
import com.transporte.pagos.gateway.AdaptadorPasarela;
import com.transporte.pagos.gateway.ResultadoPasarela;
import com.transporte.pagos.gateway.SolicitudCobroPasarela;
import com.transporte.pagos.repository.PagoRepository;
import com.transporte.pagos.service.SincronizadorPagoPendienteService.EstadoSincronizacion;
import com.transporte.pagos.service.SincronizadorPagoPendienteService.ResultadoSincronizacion;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.domain.EstadoTiquete;
import com.transporte.reservas.domain.Tiquete;
import com.transporte.reservas.repository.CompraRepository;
import com.transporte.reservas.repository.TiqueteRepository;
import com.transporte.reservas.service.ExpiracionReservasService;
import com.transporte.usuarios.security.UsuarioAutenticado;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class PagoService {

    private static final Logger log = LoggerFactory.getLogger(PagoService.class);
    private static final int MAX_URL_PASARELA = 2048;

    private final PagoRepository pagoRepository;
    private final CompraRepository compraRepository;
    private final TiqueteRepository tiqueteRepository;
    private final AdaptadorPasarela adaptadorPasarela;
    private final ExpiracionReservasService expiracionReservasService;
    private final SincronizadorPagoPendienteService sincronizadorPagoPendiente;
    private final TransactionTemplate readOnlyTx;
    private final TransactionTemplate writeTx;

    @PersistenceContext
    private EntityManager entityManager;

    public PagoService(
            PagoRepository pagoRepository,
            CompraRepository compraRepository,
            TiqueteRepository tiqueteRepository,
            AdaptadorPasarela adaptadorPasarela,
            ExpiracionReservasService expiracionReservasService,
            SincronizadorPagoPendienteService sincronizadorPagoPendiente,
            PlatformTransactionManager transactionManager
    ) {
        this.pagoRepository = pagoRepository;
        this.compraRepository = compraRepository;
        this.tiqueteRepository = tiqueteRepository;
        this.adaptadorPasarela = adaptadorPasarela;
        this.expiracionReservasService = expiracionReservasService;
        this.sincronizadorPagoPendiente = sincronizadorPagoPendiente;
        this.readOnlyTx = new TransactionTemplate(transactionManager);
        this.readOnlyTx.setReadOnly(true);
        this.writeTx = new TransactionTemplate(transactionManager);
    }

    @Transactional
    public PagoResponse procesarPago(PagoRequest req, UsuarioAutenticado auth) {
        return iniciarPago(req, auth);
    }

    @Transactional
    public PagoResponse iniciarPago(PagoRequest req, UsuarioAutenticado auth) {
        if (req == null || isBlank(req.reservaId())) {
            throw ApiException.badRequest("Indica la reserva que deseas pagar.");
        }
        Integer idCompra = parsearId(req.reservaId(), "La reserva no existe.");

        expiracionReservasService.liberarReservasExpiradas();

        // Si existe un cobro PENDIENTE previo, sincronizarlo con la pasarela antes de bloquear o reintentar.
        ResultadoSincronizacion sync = sincronizadorPagoPendiente.sincronizarCompra(
                idCompra, auth.idUsuario(), req.pasajeros());
        if (sync.estado() == EstadoSincronizacion.RESUELTO_APROBADO) {
            return sync.pagoAprobado();
        }
        if (sync.estado() == EstadoSincronizacion.SIGUE_PENDIENTE) {
            throw conflictoPagoPendiente(idCompra);
        }

        Compra compra = compraRepository.findByIdForUpdate(idCompra)
                .filter(c -> c.getUsuario().getIdUsuario().equals(auth.idUsuario()))
                .orElseThrow(() -> ApiException.notFound("La reserva no existe."));
        entityManager.refresh(compra);

        if (compra.getEstado() == EstadoCompra.EXPIRADA) {
            throw ApiException.gone("RESERVA_EXPIRADA", "Se acabó el tiempo de la reserva y liberamos tus sillas.");
        }
        if (compra.getEstado() != EstadoCompra.PENDIENTE) {
            throw ApiException.conflict("RESERVA_NO_ACTIVA", "La reserva ya no está activa.");
        }
        OffsetDateTime ahora = FechaColombia.ahora();
        OffsetDateTime fechaSalida = compra.getViaje().getFechaSalida();
        if (!fechaSalida.isAfter(ahora)) {
            throw ApiException.conflict("VENTAS_CERRADAS", "Este viaje ya salió.");
        }
        if (fechaSalida.isBefore(ahora.plusMinutes(15))) {
            throw ApiException.conflict(
                    "VENTAS_CERRADAS",
                    "Las ventas para este viaje cierran 15 minutos antes de la salida."
            );
        }
        // Evita un doble cobro concurrente bajo el bloqueo FOR UPDATE de la compra.
        if (pagoRepository.findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                idCompra, TipoPago.COBRO, EstadoPago.PENDIENTE).isPresent()) {
            throw conflictoPagoPendiente(idCompra);
        }

        MetodoPago metodo = parsearMetodo(req.metodo());
        List<Tiquete> tiquetes = tiqueteRepository.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                idCompra, List.of(EstadoTiquete.RESERVADO));

        validarYAsignarPasajeros(req.pasajeros(), tiquetes);
        validarDatosMetodo(metodo, req);

        tiqueteRepository.saveAll(tiquetes);
        tiqueteRepository.flush();

        String correoComprador = compra.getUsuario().getCorreo();
        String nombreComprador = (compra.getUsuario().getNombre() + " "
                + compra.getUsuario().getApellido()).trim();
        String documentoComprador = (req.pasajeros() != null && !req.pasajeros().isEmpty())
                ? req.pasajeros().get(0).documento()
                : null;

        SolicitudCobroPasarela solicitud = new SolicitudCobroPasarela(
                compra.getIdCompra(),
                metodo,
                compra.getTotal(),
                req.tarjeta() != null ? req.tarjeta().numero() : null,
                req.pse() != null ? req.pse().banco() : null,
                req.pse() != null ? req.pse().tipoPersona() : null,
                correoComprador,
                nombreComprador,
                documentoComprador,
                req.tarjeta() != null ? req.tarjeta().vence() : null,
                req.tarjeta() != null ? req.tarjeta().cvv() : null,
                req.tarjeta() != null ? req.tarjeta().nombre() : null,
                req.tarjeta() != null ? req.tarjeta().cuotas() : null,
                compra.getExpiraEn()
        );
        ResultadoPasarela resultado = adaptadorPasarela.cobrar(solicitud);

        Pago pago = new Pago();
        pago.setCompra(compra);
        pago.setTipo(TipoPago.COBRO);
        pago.setMetodo(metodo);
        pago.setValor(compra.getTotal());
        pago.setEstado(resultado.estado());
        pago.setRefPasarela(resultado.referencia());
        pago.setMensaje(resultado.mensaje());
        pago.setUrlPasarela(acortarUrl(resultado.redirectUrl()));
        pago.setFechaHora(FechaColombia.ahora());
        Pago guardado = pagoRepository.saveAndFlush(pago);

        if (guardado.getEstado() == EstadoPago.APROBADO) {
            sincronizadorPagoPendiente.confirmarCompra(compra, tiquetes, null);
        }

        PagoResponse base = SincronizadorPagoPendienteService.toPagoResponse(guardado, compra);
        String redirectUrl = resultado.redirectUrl() != null ? resultado.redirectUrl() : base.redirectUrl();
        return new PagoResponse(base.id(), base.estado(), base.compraId(),
                base.mensaje(), redirectUrl);
    }

    private record ConsultaPagoPendiente(
            PagoResponse respuestaInmediata,
            Integer idCompra,
            String refPasarela,
            OffsetDateTime fechaHora
    ) {
    }

    public PagoResponse consultarPago(String idTexto, UsuarioAutenticado auth) {
        expiracionReservasService.liberarReservasExpiradas();
        Integer idPago = resolverIdPago(idTexto, auth);

        ConsultaPagoPendiente lectura = readOnlyTx.execute(status -> {
            Pago pago = pagoRepository.findDetalleByIdPago(idPago)
                    .filter(p -> p.getCompra().getUsuario().getIdUsuario().equals(auth.idUsuario()))
                    .orElseThrow(() -> ApiException.notFound("El pago no existe."));
            Compra compra = pago.getCompra();
            if (pago.getEstado() != EstadoPago.PENDIENTE) {
                return new ConsultaPagoPendiente(
                        SincronizadorPagoPendienteService.toPagoResponse(pago, compra),
                        null,
                        null,
                        null
                );
            }
            return new ConsultaPagoPendiente(
                    null,
                    compra.getIdCompra(),
                    pago.getRefPasarela(),
                    pago.getFechaHora()
            );
        });

        if (lectura == null) {
            throw ApiException.notFound("El pago no existe.");
        }
        if (lectura.respuestaInmediata() != null) {
            return lectura.respuestaInmediata();
        }

        ResultadoPasarela resultado = adaptadorPasarela.consultarEstado(
                lectura.refPasarela(), lectura.fechaHora());

        return writeTx.execute(status -> {
            Compra bloqueada = compraRepository.findByIdForUpdate(lectura.idCompra())
                    .filter(c -> c.getUsuario().getIdUsuario().equals(auth.idUsuario()))
                    .orElseThrow(() -> ApiException.notFound("La reserva no existe."));
            entityManager.refresh(bloqueada);

            Pago pago = pagoRepository.findByIdForUpdate(idPago)
                    .filter(p -> p.getCompra().getIdCompra().equals(bloqueada.getIdCompra()))
                    .orElseThrow(() -> ApiException.notFound("El pago no existe."));
            entityManager.refresh(pago);

            if (pago.getEstado() == EstadoPago.PENDIENTE) {
                if (resultado.estado() == EstadoPago.RECHAZADO) {
                    pago.setEstado(EstadoPago.RECHAZADO);
                    pago.setMensaje(resultado.mensaje());
                    pagoRepository.saveAndFlush(pago);
                } else if (resultado.estado() == EstadoPago.APROBADO) {
                    // Verifica que la compra siga reservada y vigente (no EXPIRADA ni CANCELADA)
                    // y sus sillas apartadas antes de emitir tiquetes, evitando violar uq_tiquete_silla_activo.
                    sincronizadorPagoPendiente.aplicarAprobacionSiVigente(pago, bloqueada, null);
                } else if (!SincronizadorPagoPendienteService.esCompraReservadaVigente(bloqueada)) {
                    sincronizadorPagoPendiente.rechazarPorReservaNoVigente(pago);
                }
            }

            return SincronizadorPagoPendienteService.toPagoResponse(pago, bloqueada);
        });
    }

    public List<PagoPendienteResponse> listarPagosPendientes(UsuarioAutenticado auth) {
        expiracionReservasService.liberarReservasExpiradas();

        Set<Integer> idsCompraCandidatos = readOnlyTx.execute(status ->
                pagoRepository.findDetalleByUsuarioAndTipoAndEstado(
                                auth.idUsuario(), TipoPago.COBRO, EstadoPago.PENDIENTE)
                        .stream()
                        .map(p -> p.getCompra().getIdCompra())
                        .collect(Collectors.toCollection(LinkedHashSet::new))
        );

        if (idsCompraCandidatos == null || idsCompraCandidatos.isEmpty()) {
            return List.of();
        }

        for (Integer idCompra : idsCompraCandidatos) {
            try {
                sincronizadorPagoPendiente.sincronizarCompra(idCompra, auth.idUsuario(), null);
            } catch (Exception ex) {
                log.warn("No se pudo sincronizar el pago pendiente de la compra {}: {}",
                        idCompra, ex.getMessage());
            }
        }

        expiracionReservasService.liberarReservasExpiradas();

        List<PagoPendienteResponse> respuesta = readOnlyTx.execute(status -> {
            List<Pago> pendientes = pagoRepository.findDetalleByUsuarioAndTipoAndEstado(
                    auth.idUsuario(), TipoPago.COBRO, EstadoPago.PENDIENTE);
            if (pendientes.isEmpty()) {
                return List.of();
            }

            OffsetDateTime ahora = FechaColombia.ahora();
            Map<Integer, Pago> pagoPorCompra = new LinkedHashMap<>();
            for (Pago p : pendientes) {
                Compra c = p.getCompra();
                if (SincronizadorPagoPendienteService.esCompraReservadaVigente(c)
                        && c.getViaje().getFechaSalida().isAfter(ahora)) {
                    pagoPorCompra.putIfAbsent(c.getIdCompra(), p);
                }
            }
            if (pagoPorCompra.isEmpty()) {
                return List.of();
            }

            Map<Integer, List<Integer>> sillasPorCompra = tiqueteRepository
                    .findByCompraIdCompraInAndEstadoInOrderBySillaNumSillaAsc(
                            pagoPorCompra.keySet(), List.of(EstadoTiquete.RESERVADO))
                    .stream()
                    .collect(Collectors.groupingBy(
                            t -> t.getCompra().getIdCompra(),
                            LinkedHashMap::new,
                            Collectors.mapping(t -> t.getSilla().getNumSilla(), Collectors.toList())
                    ));

            List<PagoPendienteResponse> resultado = new ArrayList<>(pagoPorCompra.size());
            for (Pago p : pagoPorCompra.values()) {
                Compra c = p.getCompra();
                List<Integer> sillas = sillasPorCompra.getOrDefault(c.getIdCompra(), List.of());
                String urlPasarela = p.getMetodo() == MetodoPago.PSE && !isBlank(p.getUrlPasarela())
                        ? p.getUrlPasarela()
                        : null;
                resultado.add(new PagoPendienteResponse(
                        String.valueOf(p.getIdPago()),
                        SincronizadorPagoPendienteService.codigoCompraDe(c),
                        String.valueOf(c.getViaje().getIdViaje()),
                        c.getViaje().getRuta().getTerminalOrigen().getCiudad(),
                        c.getViaje().getRuta().getTerminalDestino().getCiudad(),
                        FechaColombia.toIso(c.getViaje().getFechaSalida()),
                        sillas,
                        FechaColombia.aPesos(c.getTotal()),
                        p.getMetodo().name(),
                        p.getEstado().name(),
                        urlPasarela,
                        FechaColombia.toIso(p.getFechaHora()),
                        FechaColombia.toIso(c.getExpiraEn())
                ));
            }
            return resultado;
        });

        return respuesta != null ? respuesta : List.of();
    }

    public CancelarPagoPendienteResponse cancelarPagoPendiente(String idPagoTexto, UsuarioAutenticado auth) {
        Integer idPago = parsearId(idPagoTexto, "El pago no existe.");
        expiracionReservasService.liberarReservasExpiradas();

        Integer idCompra = readOnlyTx.execute(status -> {
            Pago pago = pagoRepository.findDetalleByIdPago(idPago)
                    .filter(p -> p.getTipo() == TipoPago.COBRO)
                    .orElseThrow(() -> ApiException.notFound("El pago no existe."));
            if (!pago.getCompra().getUsuario().getIdUsuario().equals(auth.idUsuario())) {
                throw ApiException.forbidden("Este pago pertenece a otra cuenta.");
            }
            return pago.getCompra().getIdCompra();
        });

        return sincronizadorPagoPendiente.cancelarIntentoPendiente(idCompra, idPago, auth.idUsuario());
    }

    private ApiException conflictoPagoPendiente(Integer idCompra) {
        Map<String, Object> detalles = compraRepository.findDetalleByIdCompra(idCompra)
                .flatMap(compra -> pagoRepository
                        .findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                                idCompra, TipoPago.COBRO, EstadoPago.PENDIENTE)
                        .map(pago -> SincronizadorPagoPendienteService.construirDetallesPagoPendiente(compra, pago)))
                .orElse(Map.of());
        return ApiException.conflict(
                "PAGO_PENDIENTE",
                "Ya tienes un pago en proceso para esta reserva. Espera la respuesta de tu banco.",
                detalles
        );
    }

    private static String acortarUrl(String url) {
        if (isBlank(url)) {
            return null;
        }
        String limpia = url.trim();
        if (limpia.length() > MAX_URL_PASARELA) {
            log.warn("URL de pasarela supera {} caracteres ({}); no se persiste truncada.",
                    MAX_URL_PASARELA, limpia.length());
            return null;
        }
        return limpia;
    }

    private static void validarYAsignarPasajeros(List<PasajeroPagoRequest> pasajeros, List<Tiquete> tiquetes) {
        if (pasajeros == null || pasajeros.size() != tiquetes.size()) {
            throw ApiException.badRequest("Debe haber un pasajero por cada silla reservada.");
        }

        Map<Integer, PasajeroPagoRequest> porSilla = new LinkedHashMap<>();
        for (PasajeroPagoRequest p : pasajeros) {
            if (p == null || p.silla() == null) {
                throw ApiException.badRequest("Debe haber un pasajero por cada silla reservada.");
            }
            if (isBlank(p.nombre()) || p.nombre().trim().length() < 3
                    || isBlank(p.documento()) || p.documento().trim().length() < 5) {
                throw ApiException.badRequest("Cada pasajero necesita nombre completo y documento.");
            }
            porSilla.put(p.silla(), p);
        }

        Map<Integer, Tiquete> tiquetePorSilla = tiquetes.stream()
                .collect(Collectors.toMap(t -> t.getSilla().getNumSilla(), t -> t));

        if (!porSilla.keySet().equals(tiquetePorSilla.keySet())) {
            throw ApiException.badRequest("Debe haber un pasajero por cada silla reservada.");
        }

        for (Tiquete t : tiquetes) {
            PasajeroPagoRequest pasajero = porSilla.get(t.getSilla().getNumSilla());
            t.setNombrePasajero(pasajero.nombre().trim());
            t.setDocumentoPasajero(pasajero.documento().trim());
        }
    }

    private static void validarDatosMetodo(MetodoPago metodo, PagoRequest req) {
        if (metodo == MetodoPago.TARJETA) {
            String numero = req.tarjeta() != null && req.tarjeta().numero() != null
                    ? req.tarjeta().numero().replaceAll("\\D", "")
                    : "";
            if (numero.length() < 13) {
                throw ApiException.badRequest("El número de la tarjeta no es válido.");
            }
        }
    }

    private static MetodoPago parsearMetodo(String metodoTexto) {
        if (isBlank(metodoTexto)) {
            throw ApiException.badRequest("Indica el método de pago.");
        }
        return switch (metodoTexto.trim().toLowerCase(Locale.ROOT)) {
            case "tarjeta" -> MetodoPago.TARJETA;
            case "pse" -> MetodoPago.PSE;
            default -> throw ApiException.badRequest("El método de pago debe ser tarjeta o pse.");
        };
    }

    private Integer resolverIdPago(String idTexto, UsuarioAutenticado auth) {
        if (!isBlank(idTexto) && idTexto.trim().toUpperCase(Locale.ROOT).startsWith("TRANSP-")) {
            String ref = idTexto.trim();
            Integer encontrado = readOnlyTx.execute(status -> {
                List<Integer> ids = entityManager.createQuery("""
                                SELECT p.idPago FROM Pago p
                                JOIN p.compra c
                                WHERE c.usuario.idUsuario = :idUsuario
                                  AND p.tipo = :tipo
                                  AND p.refPasarela = :ref
                                ORDER BY p.fechaHora DESC
                                """, Integer.class)
                        .setParameter("idUsuario", auth.idUsuario())
                        .setParameter("tipo", TipoPago.COBRO)
                        .setParameter("ref", ref)
                        .setMaxResults(1)
                        .getResultList();
                return ids.isEmpty() ? null : ids.get(0);
            });
            if (encontrado == null) {
                throw ApiException.notFound("El pago no existe.");
            }
            return encontrado;
        }
        return parsearId(idTexto, "El pago no existe.");
    }

    private static Integer parsearId(String idTexto, String mensajeNoEncontrado) {
        try {
            return Integer.valueOf(idTexto.trim());
        } catch (RuntimeException ex) {
            throw ApiException.notFound(mensajeNoEncontrado);
        }
    }

    private static boolean isBlank(String texto) {
        return texto == null || texto.trim().isEmpty();
    }
}
