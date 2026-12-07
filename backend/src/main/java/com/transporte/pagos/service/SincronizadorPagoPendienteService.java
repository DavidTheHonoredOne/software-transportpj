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
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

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

    @PersistenceContext
    private EntityManager entityManager;

    public SincronizadorPagoPendienteService(
            PagoRepository pagoRepository,
            CompraRepository compraRepository,
            TiqueteRepository tiqueteRepository,
            SillaRepository sillaRepository,
            AdaptadorPasarela adaptadorPasarela,
            ExpiracionReservasService expiracionReservasService,
            ApplicationEventPublisher eventoPublisher
    ) {
        this.pagoRepository = pagoRepository;
        this.compraRepository = compraRepository;
        this.tiqueteRepository = tiqueteRepository;
        this.sillaRepository = sillaRepository;
        this.adaptadorPasarela = adaptadorPasarela;
        this.expiracionReservasService = expiracionReservasService;
        this.eventoPublisher = eventoPublisher;
    }

    /**
     * Consulta en la pasarela el estado real de cualquier cobro {@code PENDIENTE} asociado a la compra.
     * Debe invocarse antes de adquirir bloqueos {@code FOR UPDATE} sobre la misma compra en la transacción externa.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ResultadoSincronizacion sincronizarCompra(
            Integer idCompra,
            Integer idUsuarioEsperado,
            List<PasajeroPagoRequest> pasajerosRespaldo
    ) {
        Compra compra = compraRepository.findByIdForUpdate(idCompra).orElse(null);
        if (compra == null) {
            return ResultadoSincronizacion.sinPagoPendiente();
        }
        if (idUsuarioEsperado != null && !compra.getUsuario().getIdUsuario().equals(idUsuarioEsperado)) {
            return ResultadoSincronizacion.sinPagoPendiente();
        }

        Pago pago = pagoRepository.findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                idCompra, TipoPago.COBRO, EstadoPago.PENDIENTE).orElse(null);
        if (pago == null) {
            return ResultadoSincronizacion.sinPagoPendiente();
        }

        if (!esCompraReservadaVigente(compra)) {
            rechazarPorReservaNoVigente(pago);
            return ResultadoSincronizacion.sinPagoPendiente();
        }

        ResultadoPasarela resultado = adaptadorPasarela.consultarEstado(
                pago.getRefPasarela(), pago.getFechaHora());

        if (resultado.estado() == EstadoPago.PENDIENTE) {
            if (!esCompraReservadaVigente(compra)) {
                rechazarPorReservaNoVigente(pago);
                return ResultadoSincronizacion.sinPagoPendiente();
            }
            return ResultadoSincronizacion.siguePendiente();
        }

        if (resultado.estado() == EstadoPago.RECHAZADO) {
            pago.setEstado(EstadoPago.RECHAZADO);
            pago.setMensaje(resultado.mensaje());
            pagoRepository.saveAndFlush(pago);
            return ResultadoSincronizacion.resueltoRechazado();
        }

        boolean confirmada = aplicarAprobacionSiVigente(pago, compra, pasajerosRespaldo);
        if (!confirmada) {
            return ResultadoSincronizacion.resueltoRechazado();
        }
        return ResultadoSincronizacion.resueltoAprobado(toPagoResponse(pago, compra));
    }

    /**
     * Cancela de forma segura un intento de pago {@code PENDIENTE} verificando primero contra la pasarela
     * bajo bloqueo pesimista ({@code FOR UPDATE}) que el cobro no haya sido aprobado ni esté activamente
     * {@code in_process} en el banco.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public CancelarPagoPendienteResponse cancelarIntentoPendiente(
            Integer idCompra,
            Integer idPago,
            Integer idUsuario
    ) {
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
            return CancelarPagoPendienteResponse.aprobado(codigoCompraDe(compra));
        }

        if (pago.getEstado() == EstadoPago.RECHAZADO) {
            if (compra.getEstado() == EstadoCompra.PENDIENTE && !tieneOtroCobroActivo(idCompra, idPago)) {
                liberarCompraYSillasBloqueadas(compra);
            }
            return CancelarPagoPendienteResponse.cancelado();
        }

        ResultadoPasarela resultado = adaptadorPasarela.consultarEstado(
                pago.getRefPasarela(), pago.getFechaHora());

        if (resultado.estado() == EstadoPago.APROBADO) {
            boolean confirmada = aplicarAprobacionSiVigente(pago, compra, null);
            if (confirmada) {
                return CancelarPagoPendienteResponse.aprobado(codigoCompraDe(compra));
            }
            if (compra.getEstado() == EstadoCompra.PENDIENTE) {
                liberarCompraYSillasBloqueadas(compra);
            }
            return CancelarPagoPendienteResponse.cancelado();
        }

        if (resultado.estado() == EstadoPago.PENDIENTE && resultado.enProcesoBancario()) {
            if (!esCompraReservadaVigente(compra)) {
                rechazarPorReservaNoVigente(pago);
                if (compra.getEstado() == EstadoCompra.PENDIENTE) {
                    liberarCompraYSillasBloqueadas(compra);
                }
                return CancelarPagoPendienteResponse.cancelado();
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
        return CancelarPagoPendienteResponse.cancelado();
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
        if (!esCompraReservadaVigente(compraBloqueada)) {
            rechazarPorReservaNoVigente(pago);
            return false;
        }

        List<Tiquete> tiquetes = tiqueteRepository.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                compraBloqueada.getIdCompra(), List.of(EstadoTiquete.RESERVADO));
        if (tiquetes.isEmpty()) {
            rechazarPorReservaNoVigente(pago);
            return false;
        }

        completarPasajerosFaltantes(tiquetes, pasajerosRespaldo);
        for (Tiquete t : tiquetes) {
            if (isBlank(t.getNombrePasajero()) || isBlank(t.getDocumentoPasajero())) {
                rechazarPorReservaNoVigente(pago);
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
            rechazarPorReservaNoVigente(pago);
            return false;
        }

        pago.setEstado(EstadoPago.APROBADO);
        pago.setMensaje(null);
        pagoRepository.saveAndFlush(pago);

        confirmarCompra(compraBloqueada, tiquetes, sillasBloqueadas);
        return true;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void confirmarCompra(Compra compra, List<Tiquete> tiquetes, List<Silla> sillasPrebloqueadas) {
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
