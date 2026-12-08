package com.transporte.reservas.service;

import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.EstadoViaje;
import com.transporte.logistica.domain.Silla;
import com.transporte.logistica.domain.Viaje;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.logistica.repository.ViajeRepository;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.TipoPago;
import com.transporte.pagos.repository.PagoRepository;
import com.transporte.pagos.service.SincronizadorPagoPendienteService;
import com.transporte.pagos.service.SincronizadorPagoPendienteService.EstadoSincronizacion;
import com.transporte.pagos.service.SincronizadorPagoPendienteService.ResultadoSincronizacion;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.domain.EstadoTiquete;
import com.transporte.reservas.domain.Tiquete;
import com.transporte.reservas.dto.ActualizarReservaRequest;
import com.transporte.reservas.dto.CrearReservaRequest;
import com.transporte.reservas.dto.ReservaResponse;
import com.transporte.reservas.repository.CompraRepository;
import com.transporte.reservas.repository.TiqueteRepository;
import com.transporte.usuarios.domain.Usuario;
import com.transporte.usuarios.repository.UsuarioRepository;
import com.transporte.usuarios.security.UsuarioAutenticado;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReservaService {

    private static final int MAX_PASAJEROS = 5;

    private final CompraRepository compraRepository;
    private final TiqueteRepository tiqueteRepository;
    private final SillaRepository sillaRepository;
    private final ViajeRepository viajeRepository;
    private final UsuarioRepository usuarioRepository;
    private final PagoRepository pagoRepository;
    private final ExpiracionReservasService expiracionReservasService;
    private final SincronizadorPagoPendienteService sincronizadorPagoPendiente;
    private final int reservaMinutos;

    @PersistenceContext
    private EntityManager entityManager;

    public ReservaService(
            CompraRepository compraRepository,
            TiqueteRepository tiqueteRepository,
            SillaRepository sillaRepository,
            ViajeRepository viajeRepository,
            UsuarioRepository usuarioRepository,
            PagoRepository pagoRepository,
            ExpiracionReservasService expiracionReservasService,
            SincronizadorPagoPendienteService sincronizadorPagoPendiente,
            @Value("${app.reserva.minutos:10}") int reservaMinutos
    ) {
        this.compraRepository = compraRepository;
        this.tiqueteRepository = tiqueteRepository;
        this.sillaRepository = sillaRepository;
        this.viajeRepository = viajeRepository;
        this.usuarioRepository = usuarioRepository;
        this.pagoRepository = pagoRepository;
        this.expiracionReservasService = expiracionReservasService;
        this.sincronizadorPagoPendiente = sincronizadorPagoPendiente;
        this.reservaMinutos = reservaMinutos;
    }

    @Transactional
    public ReservaResponse crearReserva(CrearReservaRequest req, UsuarioAutenticado auth) {
        if (req == null || isBlank(req.viajeId())) {
            throw ApiException.badRequest("Indica el viaje que deseas reservar.");
        }
        Integer idViaje = parsearId(req.viajeId(), "Este viaje no existe.");

        expiracionReservasService.liberarReservasExpiradas();

        Viaje viaje = viajeRepository.findDetalleById(idViaje)
                .filter(v -> v.getEstado() != EstadoViaje.CANCELADO)
                .orElseThrow(() -> ApiException.notFound("Este viaje no existe."));

        OffsetDateTime ahora = FechaColombia.ahora();
        if (!viaje.getFechaSalida().isAfter(ahora)) {
            throw ApiException.badRequest("Este viaje ya salió.");
        }
        if (viaje.getFechaSalida().isBefore(ahora.plusMinutes(15))) {
            throw ApiException.conflict(
                    "VENTAS_CERRADAS",
                    "Las ventas para este viaje cierran 15 minutos antes de la salida."
            );
        }

        List<Integer> ordenadas = validarYOrdenarSillas(req.sillas(), viaje.getBus().getCapacidad());

        liberarReservasActivasDelUsuario(auth.idUsuario());

        List<Silla> sillas = sillaRepository.findByViajeAndNumSillaInForUpdate(idViaje, ordenadas);
        Map<Integer, Silla> sillaPorNumero = sillas.stream()
                .collect(Collectors.toMap(Silla::getNumSilla, s -> s, (a, b) -> a, LinkedHashMap::new));

        List<Integer> enConflicto = new ArrayList<>();
        for (Integer num : ordenadas) {
            Silla silla = sillaPorNumero.get(num);
            if (silla == null || silla.getEstado() != EstadoSilla.LIBRE) {
                enConflicto.add(num);
            }
        }
        if (!enConflicto.isEmpty()) {
            throw ApiException.conflict(
                    "SILLA_OCUPADA",
                    mensajeSillaOcupada(enConflicto),
                    Map.of("sillas", enConflicto)
            );
        }

        Usuario usuario = usuarioRepository.findById(auth.idUsuario())
                .orElseThrow(() -> ApiException.unauthorized("NO_AUTENTICADO", "Tu sesión venció. Ingresa de nuevo."));

        Compra compra = new Compra();
        compra.setUsuario(usuario);
        compra.setViaje(viaje);
        compra.setFechaHora(ahora);
        compra.setExpiraEn(ahora.plusMinutes(reservaMinutos));
        compra.setTotal(viaje.getPrecio().multiply(BigDecimal.valueOf(ordenadas.size())));
        compra.setEstado(EstadoCompra.PENDIENTE);
        Compra guardada = compraRepository.saveAndFlush(compra);

        List<Tiquete> nuevosTiquetes = new ArrayList<>(ordenadas.size());
        List<Silla> sillasActualizadas = new ArrayList<>(ordenadas.size());
        for (Integer num : ordenadas) {
            Silla silla = sillaPorNumero.get(num);
            silla.setEstado(EstadoSilla.RESERVADA);
            sillasActualizadas.add(silla);

            Tiquete tiquete = new Tiquete();
            tiquete.setCompra(guardada);
            tiquete.setSilla(silla);
            tiquete.setCodigo(generarCodigoReserva(guardada.getIdCompra(), num));
            tiquete.setValor(viaje.getPrecio());
            tiquete.setEstado(EstadoTiquete.RESERVADO);
            nuevosTiquetes.add(tiquete);
        }

        sillaRepository.saveAll(sillasActualizadas);
        sillaRepository.flush();
        tiqueteRepository.saveAll(nuevosTiquetes);
        tiqueteRepository.flush();

        expiracionReservasService.sincronizarSillasLibres(idViaje);

        return toReservaResponse(guardada, ordenadas);
    }

    @Transactional
    public ReservaResponse actualizarReserva(
            String idTexto,
            ActualizarReservaRequest req,
            UsuarioAutenticado auth
    ) {
        Integer idCompra = parsearId(idTexto, "La reserva no existe.");
        expiracionReservasService.liberarReservasExpiradas();

        ResultadoSincronizacion sync = sincronizadorPagoPendiente.sincronizarCompra(
                idCompra, auth.idUsuario(), null);
        if (sync.estado() == EstadoSincronizacion.SIGUE_PENDIENTE) {
            throw conflictoPagoPendiente(idCompra);
        }

        Compra compra = compraRepository.findByIdForUpdate(idCompra)
                .orElseThrow(() -> ApiException.notFound("La reserva no existe."));
        entityManager.refresh(compra);

        if (!compra.getUsuario().getIdUsuario().equals(auth.idUsuario())) {
            throw ApiException.forbidden("Esta reserva es de otra cuenta.");
        }

        if (compra.getEstado() == EstadoCompra.EXPIRADA) {
            throw ApiException.gone("RESERVA_EXPIRADA", "Se acabó el tiempo de la reserva y liberamos tus sillas.");
        }
        if (compra.getEstado() != EstadoCompra.PENDIENTE) {
            throw ApiException.conflict("RESERVA_NO_ACTIVA", "La reserva ya no está activa.");
        }
        if (tienePagoPendiente(idCompra)) {
            throw conflictoPagoPendiente(idCompra);
        }

        Integer idViaje = compra.getViaje().getIdViaje();
        Viaje viaje = viajeRepository.findDetalleById(idViaje)
                .orElseThrow(() -> ApiException.notFound("Este viaje no existe."));

        OffsetDateTime ahora = FechaColombia.ahora();
        if (!viaje.getFechaSalida().isAfter(ahora)) {
            throw ApiException.badRequest("Este viaje ya salió.");
        }
        if (viaje.getFechaSalida().isBefore(ahora.plusMinutes(15))) {
            throw ApiException.conflict(
                    "VENTAS_CERRADAS",
                    "Las ventas para este viaje cierran 15 minutos antes de la salida."
            );
        }

        List<Integer> solicitadas = validarYOrdenarSillas(
                req != null ? req.sillas() : null,
                viaje.getBus().getCapacidad()
        );

        List<Tiquete> tiquetesActuales = tiqueteRepository
                .findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                        idCompra, List.of(EstadoTiquete.RESERVADO));

        Map<Integer, Tiquete> tiquetePorSilla = tiquetesActuales.stream()
                .collect(Collectors.toMap(t -> t.getSilla().getNumSilla(), t -> t, (a, b) -> a, LinkedHashMap::new));
        Set<Integer> actualesSet = tiquetePorSilla.keySet();
        Set<Integer> solicitadasSet = new LinkedHashSet<>(solicitadas);

        Set<Integer> todasOrdenadas = new TreeSet<>(actualesSet);
        todasOrdenadas.addAll(solicitadasSet);

        List<Silla> sillasBloqueadas = sillaRepository.findByViajeAndNumSillaInForUpdate(idViaje, todasOrdenadas);
        Map<Integer, Silla> sillaPorNumero = sillasBloqueadas.stream()
                .collect(Collectors.toMap(Silla::getNumSilla, s -> s, (a, b) -> a, LinkedHashMap::new));

        List<Integer> agregadas = solicitadas.stream()
                .filter(num -> !actualesSet.contains(num))
                .toList();

        List<Integer> enConflicto = new ArrayList<>();
        for (Integer num : agregadas) {
            Silla silla = sillaPorNumero.get(num);
            if (silla == null || silla.getEstado() != EstadoSilla.LIBRE) {
                enConflicto.add(num);
            }
        }
        if (!enConflicto.isEmpty()) {
            throw ApiException.conflict(
                    "SILLA_OCUPADA",
                    mensajeSillaOcupada(enConflicto),
                    Map.of("sillas", enConflicto)
            );
        }

        List<Tiquete> tiquetesRemovidos = new ArrayList<>();
        List<Silla> sillasLiberadas = new ArrayList<>();
        for (Integer numActual : actualesSet) {
            if (!solicitadasSet.contains(numActual)) {
                Tiquete t = tiquetePorSilla.get(numActual);
                t.setEstado(EstadoTiquete.LIBERADO);
                tiquetesRemovidos.add(t);

                Silla s = sillaPorNumero.get(numActual);
                if (s != null && s.getEstado() == EstadoSilla.RESERVADA) {
                    s.setEstado(EstadoSilla.LIBRE);
                    sillasLiberadas.add(s);
                }
            }
        }

        // Persistir liberación antes de insertar nuevos tiquetes para respetar trg_validar_max_tiquetes_compra.
        if (!tiquetesRemovidos.isEmpty()) {
            tiqueteRepository.saveAll(tiquetesRemovidos);
            tiqueteRepository.flush();
        }
        if (!sillasLiberadas.isEmpty()) {
            sillaRepository.saveAll(sillasLiberadas);
            sillaRepository.flush();
        }

        List<Tiquete> tiquetesNuevos = new ArrayList<>();
        List<Silla> sillasReservadas = new ArrayList<>();
        for (Integer numNueva : agregadas) {
            Silla silla = sillaPorNumero.get(numNueva);
            silla.setEstado(EstadoSilla.RESERVADA);
            sillasReservadas.add(silla);

            Tiquete nuevo = new Tiquete();
            nuevo.setCompra(compra);
            nuevo.setSilla(silla);
            nuevo.setCodigo(generarCodigoReserva(compra.getIdCompra(), numNueva));
            nuevo.setValor(viaje.getPrecio());
            nuevo.setEstado(EstadoTiquete.RESERVADO);
            tiquetesNuevos.add(nuevo);
        }

        if (!sillasReservadas.isEmpty()) {
            sillaRepository.saveAll(sillasReservadas);
            sillaRepository.flush();
        }
        if (!tiquetesNuevos.isEmpty()) {
            tiqueteRepository.saveAll(tiquetesNuevos);
            tiqueteRepository.flush();
        }

        // El tiempo de expiración (expiraEn) no se reinicia en PUT /reservas/:id.
        compra.setTotal(viaje.getPrecio().multiply(BigDecimal.valueOf(solicitadas.size())));
        compraRepository.saveAndFlush(compra);

        expiracionReservasService.sincronizarSillasLibres(idViaje);

        return toReservaResponse(compra, solicitadas);
    }

    @Transactional(readOnly = true)
    public ReservaResponse obtenerReserva(String idTexto, UsuarioAutenticado auth) {
        Integer idCompra = parsearId(idTexto, "La reserva no existe.");
        expiracionReservasService.liberarReservasExpiradas();

        Compra compra = compraRepository.findById(idCompra)
                .orElseThrow(() -> ApiException.notFound("La reserva no existe."));
        if (!compra.getUsuario().getIdUsuario().equals(auth.idUsuario())) {
            throw ApiException.forbidden("Esta reserva es de otra cuenta.");
        }

        if (compra.getEstado() == EstadoCompra.EXPIRADA) {
            throw ApiException.gone("RESERVA_EXPIRADA", "Se acabó el tiempo de la reserva y liberamos tus sillas.");
        }

        List<EstadoTiquete> estadosVisibles = switch (compra.getEstado()) {
            case PENDIENTE -> List.of(EstadoTiquete.RESERVADO);
            case CONFIRMADA, CANCELADA -> List.of(EstadoTiquete.PAGADO, EstadoTiquete.CANCELADO);
            case EXPIRADA -> List.of(EstadoTiquete.EXPIRADO);
            case LIBERADA -> List.of(EstadoTiquete.LIBERADO);
        };

        List<Integer> sillas = tiqueteRepository
                .findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(idCompra, estadosVisibles)
                .stream()
                .map(t -> t.getSilla().getNumSilla())
                .toList();

        Map<String, Object> detallesPagoPendiente = null;
        if (compra.getEstado() == EstadoCompra.PENDIENTE) {
            detallesPagoPendiente = pagoRepository
                    .findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                            idCompra, TipoPago.COBRO, EstadoPago.PENDIENTE)
                    .map(pago -> SincronizadorPagoPendienteService.construirDetallesPagoPendiente(compra, pago))
                    .orElse(null);
        }

        return toReservaResponse(compra, sillas, detallesPagoPendiente);
    }

    @Transactional
    public void liberarReserva(String idTexto, UsuarioAutenticado auth) {
        Integer idCompra;
        try {
            idCompra = Integer.valueOf(idTexto.trim());
        } catch (RuntimeException ex) {
            return;
        }

        expiracionReservasService.liberarReservasExpiradas();

        ResultadoSincronizacion sync = sincronizadorPagoPendiente.sincronizarCompra(
                idCompra, auth.idUsuario(), null);
        if (sync.estado() == EstadoSincronizacion.SIGUE_PENDIENTE) {
            throw conflictoPagoPendiente(idCompra);
        }
        if (sync.estado() == EstadoSincronizacion.RESUELTO_APROBADO) {
            throw ApiException.conflict("RESERVA_NO_ACTIVA", "La reserva ya no está activa.");
        }

        Compra compra = compraRepository.findByIdForUpdate(idCompra).orElse(null);
        if (compra == null) {
            return;
        }
        entityManager.refresh(compra);

        if (!compra.getUsuario().getIdUsuario().equals(auth.idUsuario())) {
            throw ApiException.forbidden("Esta reserva es de otra cuenta.");
        }
        if (compra.getEstado() != EstadoCompra.PENDIENTE) {
            return;
        }
        if (tienePagoPendiente(idCompra)) {
            throw conflictoPagoPendiente(idCompra);
        }

        liberarCompraPendiente(compra);
        expiracionReservasService.sincronizarSillasLibres(compra.getViaje().getIdViaje());
    }

    private void liberarReservasActivasDelUsuario(Integer idUsuario) {
        List<Compra> activas = compraRepository.findByUsuarioIdUsuarioAndEstado(
                idUsuario, EstadoCompra.PENDIENTE);
        if (activas.isEmpty()) {
            return;
        }
        for (Compra c : activas) {
            ResultadoSincronizacion sync = sincronizadorPagoPendiente.sincronizarCompra(
                    c.getIdCompra(), idUsuario, null);
            if (sync.estado() == EstadoSincronizacion.SIGUE_PENDIENTE) {
                throw conflictoPagoPendiente(c.getIdCompra());
            }
            if (sync.estado() == EstadoSincronizacion.RESUELTO_APROBADO) {
                throw ApiException.conflict("RESERVA_NO_ACTIVA", "La reserva ya no está activa.");
            }
        }

        Set<Integer> viajesAfectados = new LinkedHashSet<>();
        for (Compra c : activas) {
            Compra bloqueada = compraRepository.findByIdForUpdate(c.getIdCompra()).orElse(null);
            if (bloqueada != null) {
                entityManager.refresh(bloqueada);
                if (bloqueada.getEstado() == EstadoCompra.PENDIENTE) {
                    if (tienePagoPendiente(bloqueada.getIdCompra())) {
                        throw conflictoPagoPendiente(bloqueada.getIdCompra());
                    }
                    liberarCompraPendiente(bloqueada);
                    viajesAfectados.add(bloqueada.getViaje().getIdViaje());
                }
            }
        }
        for (Integer idViaje : viajesAfectados) {
            expiracionReservasService.sincronizarSillasLibres(idViaje);
        }
    }

    private boolean tienePagoPendiente(Integer idCompra) {
        return pagoRepository.findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                idCompra, TipoPago.COBRO, EstadoPago.PENDIENTE).isPresent();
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
                "Tienes un pago en proceso para esta reserva. Espera la confirmación antes de cambiar tus sillas.",
                detalles
        );
    }

    private void liberarCompraPendiente(Compra compra) {
        List<Tiquete> tiquetes = tiqueteRepository.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
                compra.getIdCompra(), List.of(EstadoTiquete.RESERVADO));
        List<Silla> sillas = new ArrayList<>(tiquetes.size());
        for (Tiquete t : tiquetes) {
            t.setEstado(EstadoTiquete.LIBERADO);
            Silla s = t.getSilla();
            if (s.getEstado() == EstadoSilla.RESERVADA) {
                s.setEstado(EstadoSilla.LIBRE);
                sillas.add(s);
            }
        }
        if (!tiquetes.isEmpty()) {
            tiqueteRepository.saveAll(tiquetes);
            tiqueteRepository.flush();
        }
        if (!sillas.isEmpty()) {
            sillaRepository.saveAll(sillas);
            sillaRepository.flush();
        }
        compra.setEstado(EstadoCompra.LIBERADA);
        compraRepository.saveAndFlush(compra);
    }

    private static List<Integer> validarYOrdenarSillas(List<Integer> sillas, int capacidad) {
        if (sillas == null || sillas.isEmpty()) {
            throw ApiException.badRequest("Elige al menos una silla.");
        }
        if (sillas.size() > MAX_PASAJEROS) {
            throw ApiException.badRequest("Máximo " + MAX_PASAJEROS + " pasajeros por compra.");
        }
        Set<Integer> unicas = new HashSet<>();
        for (Integer s : sillas) {
            if (s == null || s < 1 || s > capacidad) {
                throw ApiException.badRequest("Hay sillas que no existen.");
            }
            if (!unicas.add(s)) {
                throw ApiException.badRequest("Hay sillas repetidas.");
            }
        }
        return sillas.stream().sorted().toList();
    }

    private static ReservaResponse toReservaResponse(Compra compra, List<Integer> sillas) {
        return toReservaResponse(compra, sillas, null);
    }

    private static ReservaResponse toReservaResponse(
            Compra compra,
            List<Integer> sillas,
            Map<String, Object> detallesPagoPendiente
    ) {
        String estadoTexto = switch (compra.getEstado()) {
            case PENDIENTE -> "activa";
            case CONFIRMADA, CANCELADA -> "pagada";
            case EXPIRADA -> "expirada";
            case LIBERADA -> "liberada";
        };
        return new ReservaResponse(
                String.valueOf(compra.getIdCompra()),
                String.valueOf(compra.getViaje().getIdViaje()),
                sillas,
                FechaColombia.toIso(compra.getFechaHora()),
                FechaColombia.toIso(compra.getExpiraEn()),
                estadoTexto,
                detallesPagoPendiente,
                detallesPagoPendiente
        );
    }

    private static String mensajeSillaOcupada(List<Integer> sillas) {
        if (sillas.size() == 1) {
            return "La silla " + sillas.get(0) + " ya la tomó otra persona.";
        }
        String lista = sillas.stream().map(String::valueOf).collect(Collectors.joining(", "));
        return "Las sillas " + lista + " ya las tomaron otras personas.";
    }

    private static String generarCodigoReserva(Integer idCompra, Integer numSilla) {
        String sufijo = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        return "RES-" + idCompra + "-" + numSilla + "-" + sufijo;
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
