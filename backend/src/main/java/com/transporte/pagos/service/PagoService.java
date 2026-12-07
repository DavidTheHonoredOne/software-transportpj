package com.transporte.pagos.service;

import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import com.transporte.pagos.domain.Pago;
import com.transporte.pagos.domain.TipoPago;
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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PagoService {

    private final PagoRepository pagoRepository;
    private final CompraRepository compraRepository;
    private final TiqueteRepository tiqueteRepository;
    private final AdaptadorPasarela adaptadorPasarela;
    private final ExpiracionReservasService expiracionReservasService;
    private final SincronizadorPagoPendienteService sincronizadorPagoPendiente;

    @PersistenceContext
    private EntityManager entityManager;

    public PagoService(
            PagoRepository pagoRepository,
            CompraRepository compraRepository,
            TiqueteRepository tiqueteRepository,
            AdaptadorPasarela adaptadorPasarela,
            ExpiracionReservasService expiracionReservasService,
            SincronizadorPagoPendienteService sincronizadorPagoPendiente
    ) {
        this.pagoRepository = pagoRepository;
        this.compraRepository = compraRepository;
        this.tiqueteRepository = tiqueteRepository;
        this.adaptadorPasarela = adaptadorPasarela;
        this.expiracionReservasService = expiracionReservasService;
        this.sincronizadorPagoPendiente = sincronizadorPagoPendiente;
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
            throw ApiException.conflict("PAGO_PENDIENTE",
                    "Ya tienes un pago en proceso para esta reserva. Espera la respuesta de tu banco.");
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
        // Evita un doble cobro concurrente bajo el bloqueo FOR UPDATE de la compra.
        if (pagoRepository.findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                idCompra, TipoPago.COBRO, EstadoPago.PENDIENTE).isPresent()) {
            throw ApiException.conflict("PAGO_PENDIENTE",
                    "Ya tienes un pago en proceso para esta reserva. Espera la respuesta de tu banco.");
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
                req.tarjeta() != null ? req.tarjeta().cuotas() : null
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
        pago.setFechaHora(FechaColombia.ahora());
        Pago guardado = pagoRepository.saveAndFlush(pago);

        if (guardado.getEstado() == EstadoPago.APROBADO) {
            sincronizadorPagoPendiente.confirmarCompra(compra, tiquetes, null);
        }

        PagoResponse base = SincronizadorPagoPendienteService.toPagoResponse(guardado, compra);
        return new PagoResponse(base.id(), base.estado(), base.compraId(),
                base.mensaje(), resultado.redirectUrl());
    }

    @Transactional
    public PagoResponse consultarPago(String idTexto, UsuarioAutenticado auth) {
        Integer idPago = parsearId(idTexto, "El pago no existe.");

        expiracionReservasService.liberarReservasExpiradas();

        Pago pago = pagoRepository.findDetalleByIdPago(idPago)
                .filter(p -> p.getCompra().getUsuario().getIdUsuario().equals(auth.idUsuario()))
                .orElseThrow(() -> ApiException.notFound("El pago no existe."));

        Compra compra = pago.getCompra();

        if (pago.getEstado() == EstadoPago.PENDIENTE) {
            Compra bloqueada = compraRepository.findByIdForUpdate(compra.getIdCompra())
                    .orElseThrow(() -> ApiException.notFound("La reserva no existe."));
            entityManager.refresh(bloqueada);
            entityManager.refresh(pago);

            if (pago.getEstado() == EstadoPago.PENDIENTE) {
                ResultadoPasarela resultado = adaptadorPasarela.consultarEstado(
                        pago.getRefPasarela(), pago.getFechaHora());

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
            compra = bloqueada;
        }

        return SincronizadorPagoPendienteService.toPagoResponse(pago, compra);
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
