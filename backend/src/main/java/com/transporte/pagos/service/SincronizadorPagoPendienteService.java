package com.transporte.pagos.service;

import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.Silla;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.notificaciones.ComprobanteCompra;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import com.transporte.pagos.domain.Pago;
import com.transporte.pagos.domain.TipoPago;
import com.transporte.pagos.dto.CancelarPagoPendienteResponse;
import com.transporte.pagos.dto.PagoResponse;
import com.transporte.pagos.dto.PasajeroPagoRequest;
import com.transporte.pagos.gateway.AdaptadorPasarela;
import com.transporte.pagos.gateway.ResultadoPasarela;
import com.transporte.pagos.repository.PagoRepository;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.domain.EstadoTiquete;
import com.transporte.reservas.domain.Tiquete;
import com.transporte.reservas.repository.CompraRepository;
import com.transporte.reservas.repository.TiqueteRepository;
import com.transporte.reservas.service.ExpiracionReservasService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.DefaultTransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sincroniza pagos en estado {@link EstadoPago#PENDIENTE} contra la pasarela externa en una
 * transacción independiente ({@link Propagation#REQUIRES_NEW}) para que las confirmaciones o rechazos
 * persistan incluso cuando la operación llamante rechace luego el cambio con {@code 409 Conflict}.
 */
@Service
public class SincronizadorPagoPendienteService {

    private static final Logger log = LoggerFactory.getLogger(SincronizadorPagoPendienteService.class);
    private static final String MENSAJE_VENCIMIENTO_TARDIO =
            "El banco no confirmó el pago antes de que venciera la reserva.";
    private static final String MENSAJE_CANCELADO_POR_USUARIO =
            "Intento de pago cancelado por el usuario.";
    private static final DateTimeFormatter FECHA_SALIDA = DateTimeFormatter
            .ofPattern("EEEE, d 'de' MMMM 'de' yyyy, h:mm a", Locale.forLanguageTag("es-CO"));

    public enum EstadoSincronizacion {
        SIN_PAGO_PENDIENTE,
        SIGUE_PENDIENTE,
        RESUELTO_RECHAZADO,
        RESUELTO_APROBADO
    }

    public record ResultadoSincronizacion(EstadoSincronizacion estado, PagoResponse pagoAprobado) {
        public static ResultadoSincronizacion sinPagoPendiente() {
            return new ResultadoSincronizacion(EstadoSincronizacion.SIN_PAGO_PENDIENTE, null);
        }

        public static ResultadoSincronizacion siguePendiente() {
            return new ResultadoSincronizacion(EstadoSincronizacion.SIGUE_PENDIENTE, null);
        }

        public static ResultadoSincronizacion resueltoRechazado() {
            return new ResultadoSincronizacion(EstadoSincronizacion.RESUELTO_RECHAZADO, null);
        }

        public static ResultadoSincronizacion resueltoAprobado(PagoResponse respuesta) {
            return new ResultadoSincronizacion(EstadoSincronizacion.RESUELTO_APROBADO, respuesta);
        }
    }

    private final PagoRepository pagoRepository;
    private final CompraRepository compraRepository;
    private final TiqueteRepository tiqueteRepository;
    private final SillaRepository sillaRepository;
    private final AdaptadorPasarela adaptadorPasarela;
    private final ExpiracionReservasService expiracionReservasService;
    private final ApplicationEventPublisher eventoPublisher;
    private final TransactionTemplate requiresNewReadTx;
    private final TransactionTemplate requiresNewWriteTx;

    @PersistenceContext
    private EntityManager entityManager;

    public SincronizadorPagoPendienteService(
            PagoRepository pagoRepository,
            CompraRepository compraRepository,
            TiqueteRepository tiqueteRepository,
            SillaRepository sillaRepository,
            AdaptadorPasarela adaptadorPasarela,
            ExpiracionReservasService expiracionReservasService,
            ApplicationEventPublisher eventoPublisher,
            PlatformTransactionManager transactionManager
    ) {
        this.pagoRepository = pagoRepository;
        this.compraRepository = compraRepository;
        this.tiqueteRepository = tiqueteRepository;
        this.sillaRepository = sillaRepository;
        this.adaptadorPasarela = adaptadorPasarela;
        this.expiracionReservasService = expiracionReservasService;
        this.eventoPublisher = eventoPublisher;

        DefaultTransactionDefinition readDef =
                new DefaultTransactionDefinition(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        readDef.setReadOnly(true);
        this.requiresNewReadTx = new TransactionTemplate(transactionManager, readDef);

        DefaultTransactionDefinition writeDef =
                new DefaultTransactionDefinition(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.requiresNewWriteTx = new TransactionTemplate(transactionManager, writeDef);
    }

    private record CandidatoConsultaPasarela(
            Integer idPago,
            String refPasarela,
            OffsetDateTime fechaHora,
            boolean vigenteAlLeer
    ) {
    }

    private record ResultadoCancelacionTx(
            CancelarPagoPendienteResponse respuesta,
            String urlPasarelaParaExpirar
    ) {
    }

    /**
     * Consulta en la pasarela el estado real de cualquier cobro {@code PENDIENTE} asociado a la compra
     * ejecutando la llamada HTTP fuera del bloqueo {@code FOR UPDATE}, y aplicando la transición en una
     * transacción corta independiente ({@code PROPAGATION_REQUIRES_NEW}).
     */
    public ResultadoSincronizacion sincronizarCompra(
            Integer idCompra,
            Integer idUsuarioEsperado,
            List<PasajeroPagoRequest> pasajerosRespaldo
    ) {
        CandidatoConsultaPasarela candidato = requiresNewReadTx.execute(status -> {
            Compra compra = compraRepository.findById(idCompra).orElse(null);
            if (compra == null) {
                return null;
            }
            if (idUsuarioEsperado != null && !compra.getUsuario().getIdUsuario().equals(idUsuarioEsperado)) {
                return null;
            }
            Pago pago = pagoRepository.findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                    idCompra, TipoPago.COBRO, EstadoPago.PENDIENTE).orElse(null);
            if (pago == null) {
                return null;
            }
            return new CandidatoConsultaPasarela(
                    pago.getIdPago(),
                    pago.getRefPasarela(),
                    pago.getFechaHora(),
                    esCompraReservadaVigente(compra)
            );
        });

        if (candidato == null) {
            return ResultadoSincronizacion.sinPagoPendiente();
        }

        ResultadoPasarela resultadoExterno = candidato.vigenteAlLeer()
                ? adaptadorPasarela.consultarEstado(candidato.refPasarela(), candidato.fechaHora())
                : null;

        ResultadoSincronizacion resultadoTx = requiresNewWriteTx.execute(status -> {
            Compra compra = compraRepository.findByIdForUpdate(idCompra).orElse(null);
            if (compra == null) {
                return ResultadoSincronizacion.sinPagoPendiente();
            }
            entityManager.refresh(compra);
            if (idUsuarioEsperado != null && !compra.getUsuario().getIdUsuario().equals(idUsuarioEsperado)) {
                return ResultadoSincronizacion.sinPagoPendiente();
            }

            Pago pago = pagoRepository.findByIdForUpdate(candidato.idPago()).orElse(null);
            if (pago == null) {
                return ResultadoSincronizacion.sinPagoPendiente();
            }
            entityManager.refresh(pago);

            if (pago.getEstado() == EstadoPago.APROBADO) {
                return ResultadoSincronizacion.resueltoAprobado(toPagoResponse(pago, compra));
            }
            if (pago.getEstado() == EstadoPago.RECHAZADO) {
                boolean otroPendiente = pagoRepository
                        .findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                                idCompra, TipoPago.COBRO, EstadoPago.PENDIENTE)
                        .isPresent();
                return otroPendiente
                        ? ResultadoSincronizacion.siguePendiente()
                        : ResultadoSincronizacion.resueltoRechazado();
            }

            if (!esCompraReservadaVigente(compra) || resultadoExterno == null) {
                ejecutarRechazoPorReservaNoVigente(pago);
                return ResultadoSincronizacion.sinPagoPendiente();
            }

            if (resultadoExterno.estado() == EstadoPago.PENDIENTE) {
                return ResultadoSincronizacion.siguePendiente();
            }

            if (resultadoExterno.estado() == EstadoPago.RECHAZADO) {
                pago.setEstado(EstadoPago.RECHAZADO);
                pago.setMensaje(resultadoExterno.mensaje());
                pagoRepository.saveAndFlush(pago);
                return ResultadoSincronizacion.resueltoRechazado();
            }

            boolean confirmada = ejecutarAprobacionSiVigente(pago, compra, pasajerosRespaldo);
            if (!confirmada) {
                return ResultadoSincronizacion.resueltoRechazado();
            }
            return ResultadoSincronizacion.resueltoAprobado(toPagoResponse(pago, compra));
        });

        return resultadoTx != null ? resultadoTx : ResultadoSincronizacion.sinPagoPendiente();
    }

    /**
     * Cancela de forma segura un intento de pago {@code PENDIENTE} consultando primero la pasarela fuera de la
     * transacción de BD y revalidando luego bajo bloqueo pesimista ({@code FOR UPDATE} + {@code refresh}) que el cobro
     * no haya sido aprobado ni esté activamente {@code in_process} en el banco.
     */
    public CancelarPagoPendienteResponse cancelarIntentoPendiente(
            Integer idCompra,
            Integer idPago,
            Integer idUsuario
    ) {
        CandidatoConsultaPasarela candidato = requiresNewReadTx.execute(status -> {
            Pago pago = pagoRepository.findDetalleByIdPago(idPago)
                    .filter(p -> p.getCompra().getIdCompra().equals(idCompra) && p.getTipo() == TipoPago.COBRO)
                    .orElseThrow(() -> ApiException.notFound("El pago no existe."));
            Compra compra = pago.getCompra();
            if (!compra.getUsuario().getIdUsuario().equals(idUsuario)) {
                throw ApiException.forbidden("Este pago pertenece a otra cuenta.");
            }
            boolean requiereConsulta = pago.getEstado() == EstadoPago.PENDIENTE
                    && compra.getEstado() != EstadoCompra.CONFIRMADA;
            return new CandidatoConsultaPasarela(
                    pago.getIdPago(),
                    pago.getRefPasarela(),
                    pago.getFechaHora(),
                    requiereConsulta
            );
        });

        ResultadoPasarela resultadoExterno = (candidato != null && candidato.vigenteAlLeer())
                ? adaptadorPasarela.consultarEstado(candidato.refPasarela(), candidato.fechaHora())
                : null;

        ResultadoCancelacionTx resultadoTx = requiresNewWriteTx.execute(status -> {
            Compra compra = compraRepository.findByIdForUpdate(idCompra)
                    .orElseThrow(() -> ApiException.notFound("El pago no existe."));
            entityManager.refresh(compra);

            if (!compra.getUsuario().getIdUsuario().equals(idUsuario)) {
                throw ApiException.forbidden("Este pago pertenece a otra cuenta.");
            }

            Pago pago = pagoRepository.findByIdForUpdate(idPago)
                    .filter(p -> p.getCompra().getIdCompra().equals(idCompra) && p.getTipo() == TipoPago.COBRO)
                    .orElseThrow(() -> ApiException.notFound("El pago no existe."));
            entityManager.refresh(pago);

            if (pago.getEstado() == EstadoPago.APROBADO || compra.getEstado() == EstadoCompra.CONFIRMADA) {
                return new ResultadoCancelacionTx(
                        CancelarPagoPendienteResponse.aprobado(codigoCompraDe(compra)),
                        null
                );
            }

            if (pago.getEstado() == EstadoPago.RECHAZADO) {
                if (compra.getEstado() == EstadoCompra.PENDIENTE && !tieneOtroCobroActivo(idCompra, idPago)) {
                    liberarCompraYSillasBloqueadas(compra);
                }
                return new ResultadoCancelacionTx(CancelarPagoPendienteResponse.cancelado(), null);
            }

            ResultadoPasarela resultado = resultadoExterno != null
                    ? resultadoExterno
                    : new ResultadoPasarela(EstadoPago.PENDIENTE, pago.getRefPasarela(), null, null, false);

            if (resultado.estado() == EstadoPago.APROBADO) {
                boolean confirmada = ejecutarAprobacionSiVigente(pago, compra, null);
                if (confirmada) {
                    return new ResultadoCancelacionTx(
                            CancelarPagoPendienteResponse.aprobado(codigoCompraDe(compra)),
                            null
                    );
                }
                if (compra.getEstado() == EstadoCompra.PENDIENTE) {
                    liberarCompraYSillasBloqueadas(compra);
                }
                return new ResultadoCancelacionTx(CancelarPagoPendienteResponse.cancelado(), null);
            }

            String urlParaExpirar = pago.getMetodo() == MetodoPago.PSE && !isBlank(pago.getUrlPasarela())
                    ? pago.getUrlPasarela()
                    : null;

            if (resultado.estado() == EstadoPago.PENDIENTE && resultado.enProcesoBancario()) {
                if (!esCompraReservadaVigente(compra)) {
                    ejecutarRechazoPorReservaNoVigente(pago);
                    if (compra.getEstado() == EstadoCompra.PENDIENTE) {
                        liberarCompraYSillasBloqueadas(compra);
                    }
                    return new ResultadoCancelacionTx(CancelarPagoPendienteResponse.cancelado(), urlParaExpirar);
                }
                throw ApiException.conflict(
                        "PAGO_EN_PROCESO_BANCARIO",
                        "El banco ya está procesando el débito. Espera unos segundos y verifica nuevamente el estado de tu pago.",
                        construirDetallesPagoPendiente(compra, pago)
                );
            }

            pago.setEstado(EstadoPago.RECHAZADO);
            pago.setMensaje(!isBlank(resultado.mensaje()) ? resultado.mensaje() : MENSAJE_CANCELADO_POR_USUARIO);
            pagoRepository.saveAndFlush(pago);

            if (compra.getEstado() == EstadoCompra.PENDIENTE) {
                liberarCompraYSillasBloqueadas(compra);
            }
            return new ResultadoCancelacionTx(CancelarPagoPendienteResponse.cancelado(), urlParaExpirar);
        });

        if (resultadoTx == null) {
            return CancelarPagoPendienteResponse.cancelado();
        }
        if (!isBlank(resultadoTx.urlPasarelaParaExpirar())) {
            try {
                adaptadorPasarela.expirarIntento(resultadoTx.urlPasarelaParaExpirar());
            } catch (Exception ex) {
                log.warn("No se pudo expirar best-effort la preferencia PSE al cancelar pago {}: {}",
                        idPago, ex.getMessage());
            }
        }
        return resultadoTx.respuesta();
    }

    private boolean tieneOtroCobroActivo(Integer idCompra, Integer idPagoExcluido) {
        return pagoRepository.findByCompraIdCompraInAndTipoAndEstado(
                        List.of(idCompra), TipoPago.COBRO, EstadoPago.PENDIENTE)
                .stream()
                .anyMatch(p -> !p.getIdPago().equals(idPagoExcluido))
                || pagoRepository.findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                        idCompra, TipoPago.COBRO, EstadoPago.APROBADO)
                .isPresent();
    }

    private void liberarCompraYSillasBloqueadas(Compra compraBloqueada) {
        Integer idViaje = compraBloqueada.getViaje().getIdViaje();
        List<Tiquete> tiquetes = tiqueteRepository.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                compraBloqueada.getIdCompra(), List.of(EstadoTiquete.RESERVADO));
        List<Integer> numsSilla = tiquetes.stream()
                .map(t -> t.getSilla().getNumSilla())
                .toList();

        Map<Integer, Silla> sillaPorNumero = new LinkedHashMap<>();
        if (!numsSilla.isEmpty()) {
            List<Silla> bloqueadas = sillaRepository.findByViajeAndNumSillaInForUpdate(idViaje, numsSilla);
            for (Silla s : bloqueadas) {
                entityManager.refresh(s);
                sillaPorNumero.put(s.getNumSilla(), s);
            }
        }

        List<Silla> sillasLiberadas = new ArrayList<>(tiquetes.size());
        for (Tiquete t : tiquetes) {
            t.setEstado(EstadoTiquete.LIBERADO);
            Silla silla = sillaPorNumero.getOrDefault(t.getSilla().getNumSilla(), t.getSilla());
            if (silla.getEstado() == EstadoSilla.RESERVADA) {
                silla.setEstado(EstadoSilla.LIBRE);
                sillasLiberadas.add(silla);
            }
        }
        if (!tiquetes.isEmpty()) {
            tiqueteRepository.saveAll(tiquetes);
            tiqueteRepository.flush();
        }
        if (!sillasLiberadas.isEmpty()) {
            sillaRepository.saveAll(sillasLiberadas);
            sillaRepository.flush();
        }
        compraBloqueada.setEstado(EstadoCompra.LIBERADA);
        compraRepository.saveAndFlush(compraBloqueada);
        expiracionReservasService.sincronizarSillasLibres(idViaje);
    }

    /**
     * Verifica bajo bloqueo pesimista que la compra continúe reservada y vigente (ni {@code EXPIRADA},
     * ni {@code CANCELADA}, ni {@code LIBERADA}) y que todas sus sillas sigan apartadas antes de emitir tiquetes,
     * garantizando que jamás se viole el índice único {@code uq_tiquete_silla_activo}.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean aplicarAprobacionSiVigente(
            Pago pago,
            Compra compraBloqueada,
            List<PasajeroPagoRequest> pasajerosRespaldo
    ) {
        return ejecutarAprobacionSiVigente(pago, compraBloqueada, pasajerosRespaldo);
    }

    private boolean ejecutarAprobacionSiVigente(
            Pago pago,
            Compra compraBloqueada,
            List<PasajeroPagoRequest> pasajerosRespaldo
    ) {
        if (!esCompraReservadaVigente(compraBloqueada)) {
            ejecutarRechazoPorReservaNoVigente(pago);
            return false;
        }

        List<Tiquete> tiquetes = tiqueteRepository.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                compraBloqueada.getIdCompra(), List.of(EstadoTiquete.RESERVADO));
        if (tiquetes.isEmpty()) {
            ejecutarRechazoPorReservaNoVigente(pago);
            return false;
        }

        completarPasajerosFaltantes(tiquetes, pasajerosRespaldo);
        for (Tiquete t : tiquetes) {
            if (isBlank(t.getNombrePasajero()) || isBlank(t.getDocumentoPasajero())) {
                ejecutarRechazoPorReservaNoVigente(pago);
                return false;
            }
        }

        Integer idViaje = compraBloqueada.getViaje().getIdViaje();
        List<Integer> numsSilla = tiquetes.stream()
                .map(t -> t.getSilla().getNumSilla())
                .toList();
        List<Silla> sillasBloqueadas = sillaRepository.findByViajeAndNumSillaInForUpdate(idViaje, numsSilla);
        for (Silla s : sillasBloqueadas) {
            entityManager.refresh(s);
        }

        if (sillasBloqueadas.size() != tiquetes.size()
                || sillasBloqueadas.stream().anyMatch(s -> s.getEstado() != EstadoSilla.RESERVADA)) {
            ejecutarRechazoPorReservaNoVigente(pago);
            return false;
        }

        pago.setEstado(EstadoPago.APROBADO);
        pago.setMensaje(null);
        pagoRepository.saveAndFlush(pago);

        ejecutarConfirmacionCompra(compraBloqueada, tiquetes, sillasBloqueadas);
        return true;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void confirmarCompra(Compra compra, List<Tiquete> tiquetes, List<Silla> sillasPrebloqueadas) {
        ejecutarConfirmacionCompra(compra, tiquetes, sillasPrebloqueadas);
    }

    private void ejecutarConfirmacionCompra(Compra compra, List<Tiquete> tiquetes, List<Silla> sillasPrebloqueadas) {
        String codigoCompra = "TR-" + String.format("%06d", compra.getIdCompra());
        compra.setCodigoCompra(codigoCompra);
        compra.setEstado(EstadoCompra.CONFIRMADA);
        compraRepository.saveAndFlush(compra);

        Integer idViaje = compra.getViaje().getIdViaje();
        Map<Integer, Silla> sillaPorNumero = new LinkedHashMap<>();
        if (sillasPrebloqueadas != null) {
            for (Silla s : sillasPrebloqueadas) {
                sillaPorNumero.put(s.getNumSilla(), s);
            }
        }

        List<Silla> sillasVendidas = new ArrayList<>(tiquetes.size());
        for (Tiquete t : tiquetes) {
            t.setEstado(EstadoTiquete.PAGADO);
            t.setCodigo("KAMINO|" + codigoCompra + "|" + idViaje + "|" + t.getSilla().getNumSilla());
            Silla silla = sillaPorNumero.getOrDefault(t.getSilla().getNumSilla(), t.getSilla());
            silla.setEstado(EstadoSilla.VENDIDA);
            sillasVendidas.add(silla);
        }
        if (!tiquetes.isEmpty()) {
            tiqueteRepository.saveAll(tiquetes);
            tiqueteRepository.flush();
        }
        if (!sillasVendidas.isEmpty()) {
            sillaRepository.saveAll(sillasVendidas);
            sillaRepository.flush();
        }
        expiracionReservasService.sincronizarSillasLibres(idViaje);

        notificarComprobanteCompra(compra, tiquetes, codigoCompra);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void rechazarPorReservaNoVigente(Pago pago) {
        ejecutarRechazoPorReservaNoVigente(pago);
    }

    private void ejecutarRechazoPorReservaNoVigente(Pago pago) {
        pago.setEstado(EstadoPago.RECHAZADO);
        pago.setMensaje(MENSAJE_VENCIMIENTO_TARDIO);
        pagoRepository.saveAndFlush(pago);
    }

    public static boolean esCompraReservadaVigente(Compra compra) {
        if (compra == null || compra.getEstado() != EstadoCompra.PENDIENTE) {
            return false;
        }
        return compra.getExpiraEn() != null && compra.getExpiraEn().isAfter(FechaColombia.ahora());
    }

    public static String codigoCompraDe(Compra compra) {
        if (compra.getCodigoCompra() != null && !compra.getCodigoCompra().isBlank()) {
            return compra.getCodigoCompra();
        }
        return "TR-" + String.format("%06d", compra.getIdCompra());
    }

    public static Map<String, Object> construirDetallesPagoPendiente(Compra compra, Pago pago) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        detalles.put("codigoCompra", codigoCompraDe(compra));
        detalles.put("idPago", String.valueOf(pago.getIdPago()));
        detalles.put("metodo", pago.getMetodo().name());
        if (pago.getMetodo() == MetodoPago.PSE && !isBlank(pago.getUrlPasarela())) {
            detalles.put("urlPasarela", pago.getUrlPasarela());
        }
        detalles.put("expiraEn", FechaColombia.toIso(compra.getExpiraEn()));
        detalles.put("total", FechaColombia.aPesos(compra.getTotal()));
        detalles.put("idViaje", String.valueOf(compra.getViaje().getIdViaje()));
        detalles.put("reservaId", String.valueOf(compra.getIdCompra()));
        return detalles;
    }

    public static PagoResponse toPagoResponse(Pago pago, Compra compra) {
        String compraId = pago.getEstado() == EstadoPago.APROBADO
                ? codigoCompraDe(compra)
                : null;
        String redirectUrl = pago.getEstado() == EstadoPago.PENDIENTE
                ? pago.getUrlPasarela()
                : null;
        return new PagoResponse(
                String.valueOf(pago.getIdPago()),
                pago.getEstado().name().toLowerCase(Locale.ROOT),
                compraId,
                pago.getMensaje(),
                redirectUrl
        );
    }

    private static void completarPasajerosFaltantes(
            List<Tiquete> tiquetes,
            List<PasajeroPagoRequest> pasajerosRespaldo
    ) {
        if (pasajerosRespaldo == null || pasajerosRespaldo.isEmpty()) {
            return;
        }
        Map<Integer, PasajeroPagoRequest> porSilla = new LinkedHashMap<>();
        for (PasajeroPagoRequest p : pasajerosRespaldo) {
            if (p != null && p.silla() != null
                    && !isBlank(p.nombre()) && p.nombre().trim().length() >= 3
                    && !isBlank(p.documento()) && p.documento().trim().length() >= 5) {
                porSilla.put(p.silla(), p);
            }
        }
        for (Tiquete t : tiquetes) {
            if (isBlank(t.getNombrePasajero()) || isBlank(t.getDocumentoPasajero())) {
                PasajeroPagoRequest candidato = porSilla.get(t.getSilla().getNumSilla());
                if (candidato != null) {
                    t.setNombrePasajero(candidato.nombre().trim());
                    t.setDocumentoPasajero(candidato.documento().trim());
                }
            }
        }
    }

    private void notificarComprobanteCompra(Compra compra, List<Tiquete> tiquetes, String codigoCompra) {
        try {
            List<String> detalle = tiquetes.stream()
                    .map(t -> "Silla " + t.getSilla().getNumSilla()
                            + " - " + t.getNombrePasajero()
                            + " - Código " + t.getCodigo())
                    .toList();
            String nombre = (compra.getUsuario().getNombre() + " "
                    + compra.getUsuario().getApellido()).trim();
            ComprobanteCompra comprobante = new ComprobanteCompra(
                    compra.getUsuario().getCorreo(),
                    nombre,
                    codigoCompra,
                    compra.getViaje().getRuta().getTerminalOrigen().getCiudad(),
                    compra.getViaje().getRuta().getTerminalDestino().getCiudad(),
                    formatearFechaSalida(compra.getViaje().getFechaSalida()),
                    FechaColombia.aPesos(compra.getTotal()),
                    detalle
            );
            eventoPublisher.publishEvent(comprobante);
        } catch (Exception ex) {
            log.warn("No se pudo preparar el comprobante de la compra {}: {}",
                    codigoCompra, ex.getMessage());
        }
    }

    private static String formatearFechaSalida(OffsetDateTime fechaSalida) {
        if (fechaSalida == null) {
            return "";
        }
        String texto = fechaSalida.atZoneSameInstant(FechaColombia.ZONE_BOGOTA).format(FECHA_SALIDA);
        return Character.toUpperCase(texto.charAt(0)) + texto.substring(1);
    }

    private static boolean isBlank(String texto) {
        return texto == null || texto.trim().isEmpty();
    }
}
