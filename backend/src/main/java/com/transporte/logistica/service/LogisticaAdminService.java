package com.transporte.logistica.service;

import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.Bus;
import com.transporte.logistica.domain.Conductor;
import com.transporte.logistica.domain.EstadoBus;
import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.EstadoViaje;
import com.transporte.logistica.domain.Ruta;
import com.transporte.logistica.domain.Silla;
import com.transporte.logistica.domain.Terminal;
import com.transporte.logistica.domain.Viaje;
import com.transporte.logistica.dto.BusRequest;
import com.transporte.logistica.dto.BusResponse;
import com.transporte.logistica.dto.CambiarEstadoRequest;
import com.transporte.logistica.dto.ConductorRequest;
import com.transporte.logistica.dto.ConductorResponse;
import com.transporte.logistica.dto.ProgramarViajeRequest;
import com.transporte.logistica.dto.RutaRequest;
import com.transporte.logistica.dto.RutaResponse;
import com.transporte.logistica.dto.ViajeAdminResponse;
import com.transporte.logistica.repository.BusRepository;
import com.transporte.logistica.repository.ConductorRepository;
import com.transporte.logistica.repository.RutaRepository;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.logistica.repository.TerminalRepository;
import com.transporte.logistica.repository.ViajeRepository;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LogisticaAdminService {

    private static final DateTimeFormatter HORA_FIN_FORMATTER = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter FECHA_HORA_FIN_FORMATTER = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final TerminalRepository terminalRepository;
    private final RutaRepository rutaRepository;
    private final BusRepository busRepository;
    private final ConductorRepository conductorRepository;
    private final ViajeRepository viajeRepository;
    private final SillaRepository sillaRepository;

    public LogisticaAdminService(
            TerminalRepository terminalRepository,
            RutaRepository rutaRepository,
            BusRepository busRepository,
            ConductorRepository conductorRepository,
            ViajeRepository viajeRepository,
            SillaRepository sillaRepository
    ) {
        this.terminalRepository = terminalRepository;
        this.rutaRepository = rutaRepository;
        this.busRepository = busRepository;
        this.conductorRepository = conductorRepository;
        this.viajeRepository = viajeRepository;
        this.sillaRepository = sillaRepository;
    }

    @Transactional(readOnly = true)
    public List<RutaResponse> listarRutas() {
        return rutaRepository.findAllByOrderByIdRutaAsc().stream()
                .map(RutaResponse::from)
                .toList();
    }

    @Transactional
    public RutaResponse crearRuta(RutaRequest req) {
        validarDatosRuta(req);

        Terminal origen = resolverTerminalPorCiudad(req.origen().trim());
        Terminal destino = resolverTerminalPorCiudad(req.destino().trim());

        if (rutaRepository.findByTerminalOrigenAndTerminalDestino(origen, destino).isPresent()) {
            throw ApiException.conflict("RUTA_DUPLICADA", "Ya existe una ruta con ese origen y destino.");
        }

        Ruta ruta = new Ruta();
        ruta.setTerminalOrigen(origen);
        ruta.setTerminalDestino(destino);
        ruta.setDuracion(req.duracionMin());
        ruta.setPrecioBase(FechaColombia.dePesos(req.precio()));
        ruta.setActiva(req.activa() != null ? req.activa() : Boolean.TRUE);

        Ruta guardada = rutaRepository.save(ruta);
        return RutaResponse.from(guardada);
    }

    @Transactional
    public RutaResponse actualizarRuta(String idTexto, RutaRequest req) {
        Integer idRuta = parsearId(idTexto, "La ruta no existe.");
        Ruta ruta = rutaRepository.findWithTerminalsByIdRuta(idRuta)
                .orElseThrow(() -> ApiException.notFound("La ruta no existe."));

        validarDatosRuta(req);

        Terminal origen = resolverTerminalPorCiudad(req.origen().trim());
        Terminal destino = resolverTerminalPorCiudad(req.destino().trim());

        rutaRepository.findByTerminalOrigenAndTerminalDestino(origen, destino)
                .filter(existente -> !existente.getIdRuta().equals(idRuta))
                .ifPresent(existente -> {
                    throw ApiException.conflict("RUTA_DUPLICADA", "Ya existe una ruta con ese origen y destino.");
                });

        ruta.setTerminalOrigen(origen);
        ruta.setTerminalDestino(destino);
        ruta.setDuracion(req.duracionMin());
        ruta.setPrecioBase(FechaColombia.dePesos(req.precio()));
        if (req.activa() != null) {
            ruta.setActiva(req.activa());
        }

        return RutaResponse.from(rutaRepository.save(ruta));
    }

    @Transactional(readOnly = true)
    public List<BusResponse> listarBuses() {
        OffsetDateTime ahora = FechaColombia.ahora();
        Set<Integer> busesEnViaje = viajeRepository.findEnCursoEnInstante(ahora, EstadoViaje.CANCELADO)
                .stream()
                .map(v -> v.getBus().getIdBus())
                .collect(Collectors.toSet());

        return busRepository.findAllByOrderByIdBusAsc().stream()
                .map(b -> toBusResponse(b, busesEnViaje.contains(b.getIdBus())))
                .toList();
    }

    @Transactional
    public BusResponse crearBus(BusRequest req) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        if (req == null || isBlank(req.numero())) {
            detalles.put("numero", "Indica el número del bus.");
        }
        if (req == null || isBlank(req.placa())) {
            detalles.put("placa", "Indica la placa del bus.");
        }
        if (req == null || req.capacidad() == null || req.capacidad() <= 0 || req.capacidad() > 100) {
            detalles.put("capacidad", "La capacidad debe estar entre 1 y 100 sillas.");
        }
        if (!detalles.isEmpty()) {
            throw ApiException.badRequest("Revisa los datos del bus.", detalles);
        }

        String numero = req.numero().trim();
        String placa = req.placa().trim().toUpperCase(Locale.ROOT);

        if (busRepository.existsByNumeroIgnoreCase(numero) || busRepository.existsByPlacaIgnoreCase(placa)) {
            throw ApiException.conflict("BUS_DUPLICADO", "Ya existe un bus con ese número o placa.");
        }

        Bus bus = new Bus();
        bus.setNumero(numero);
        bus.setPlaca(placa);
        bus.setCapacidad(req.capacidad());
        bus.setDistribucion("2+2");
        bus.setEstado(EstadoBus.DISPONIBLE);

        Bus guardado = busRepository.save(bus);
        return toBusResponse(guardado, false);
    }

    @Transactional
    public BusResponse cambiarEstadoBus(String idTexto, CambiarEstadoRequest req) {
        EstadoBus nuevoEstado = parsearEstadoBusSolicitado(req);
        Integer idBus = parsearId(idTexto, "El bus no existe.");

        Bus bus = busRepository.findByIdForUpdate(idBus)
                .orElseThrow(() -> ApiException.notFound("El bus no existe."));

        OffsetDateTime ahora = FechaColombia.ahora();
        if (bus.getEstado() == nuevoEstado) {
            boolean enViajeAhora = nuevoEstado == EstadoBus.DISPONIBLE
                    && tieneViajeEnCurso(viajeRepository.findNoCanceladosPorBusConRuta(idBus, EstadoViaje.CANCELADO), ahora);
            return toBusResponse(bus, enViajeAhora);
        }

        if (nuevoEstado != EstadoBus.DISPONIBLE) {
            List<Viaje> viajes = viajeRepository.findNoCanceladosPorBusConRuta(idBus, EstadoViaje.CANCELADO);
            validarSinViajesActivosNiProgramados(
                    viajes,
                    ahora,
                    "El bus",
                    "BUS_EN_RUTA",
                    "BUS_CON_VIAJES_PROGRAMADOS"
            );
        }

        bus.setEstado(nuevoEstado);
        Bus guardado = busRepository.save(bus);
        boolean enViajeAhora = nuevoEstado == EstadoBus.DISPONIBLE
                && tieneViajeEnCurso(viajeRepository.findNoCanceladosPorBusConRuta(idBus, EstadoViaje.CANCELADO), ahora);
        return toBusResponse(guardado, enViajeAhora);
    }

    @Transactional(readOnly = true)
    public List<ConductorResponse> listarConductores() {
        OffsetDateTime ahora = FechaColombia.ahora();
        LocalDate hoy = FechaColombia.hoy();
        OffsetDateTime inicioHoy = FechaColombia.inicioDelDia(hoy);
        OffsetDateTime finHoy = FechaColombia.finDelDia(hoy);

        Set<Integer> conductoresEnViaje = viajeRepository.findEnCursoEnInstante(ahora, EstadoViaje.CANCELADO)
                .stream()
                .map(v -> v.getConductor().getIdConductor())
                .collect(Collectors.toSet());

        Map<Integer, Long> viajesHoyPorConductor = viajeRepository
                .findActivosEnRango(inicioHoy, finHoy, EstadoViaje.CANCELADO)
                .stream()
                .collect(Collectors.groupingBy(
                        v -> v.getConductor().getIdConductor(),
                        Collectors.counting()
                ));

        return conductorRepository.findAllByOrderByIdConductorAsc().stream()
                .map(c -> toConductorResponse(
                        c,
                        conductoresEnViaje.contains(c.getIdConductor()),
                        viajesHoyPorConductor.getOrDefault(c.getIdConductor(), 0L).intValue()
                ))
                .toList();
    }

    @Transactional
    public ConductorResponse crearConductor(ConductorRequest req) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        if (req == null || isBlank(req.nombres())) {
            detalles.put("nombres", "Indica los nombres del conductor.");
        }
        if (req == null || isBlank(req.apellidos())) {
            detalles.put("apellidos", "Indica los apellidos del conductor.");
        }
        if (req == null || isBlank(req.licencia())) {
            detalles.put("licencia", "Indica la licencia de conducción.");
        }
        if (!detalles.isEmpty()) {
            throw ApiException.badRequest("Revisa los datos del conductor.", detalles);
        }

        String documento = isBlank(req.documento()) ? null : req.documento().trim();
        if (documento != null && conductorRepository.findByDocumento(documento).isPresent()) {
            throw ApiException.conflict(
                    "DATOS_INVALIDOS",
                    "Ya existe un conductor con ese documento.",
                    Map.of("documento", "Ya existe un conductor con ese documento.")
            );
        }

        Conductor conductor = new Conductor();
        conductor.setNombres(req.nombres().trim());
        conductor.setApellidos(req.apellidos().trim());
        conductor.setNumeroLicencia(req.licencia().trim());
        conductor.setDocumento(documento);
        conductor.setTelefono(isBlank(req.telefono()) ? null : req.telefono().trim());
        conductor.setEstado(Boolean.TRUE);

        Conductor guardado = conductorRepository.save(conductor);
        return toConductorResponse(guardado, false, 0);
    }

    @Transactional
    public ConductorResponse cambiarEstadoConductor(String idTexto, CambiarEstadoRequest req) {
        boolean nuevoActivo = parsearEstadoConductorSolicitado(req);
        Integer idConductor = parsearId(idTexto, "El conductor no existe.");

        Conductor conductor = conductorRepository.findByIdForUpdate(idConductor)
                .orElseThrow(() -> ApiException.notFound("El conductor no existe."));

        OffsetDateTime ahora = FechaColombia.ahora();
        List<Viaje> viajes = viajeRepository.findNoCanceladosPorConductorConRuta(idConductor, EstadoViaje.CANCELADO);
        boolean activoActual = Boolean.TRUE.equals(conductor.getEstado());

        if (activoActual != nuevoActivo) {
            if (!nuevoActivo) {
                validarSinViajesActivosNiProgramados(
                        viajes,
                        ahora,
                        "El conductor",
                        "CONDUCTOR_EN_RUTA",
                        "CONDUCTOR_CON_VIAJES_PROGRAMADOS"
                );
            }
            conductor.setEstado(nuevoActivo);
            conductor = conductorRepository.save(conductor);
        }

        boolean enViajeAhora = nuevoActivo && tieneViajeEnCurso(viajes, ahora);
        int viajesHoy = contarViajesDelDia(viajes, FechaColombia.hoy());
        return toConductorResponse(conductor, enViajeAhora, viajesHoy);
    }

    @Transactional(readOnly = true)
    public List<ViajeAdminResponse> listarViajesPorFecha(String fechaTexto) {
        LocalDate fecha = isBlank(fechaTexto) ? FechaColombia.hoy() : parsearFecha(fechaTexto);
        OffsetDateTime inicio = FechaColombia.inicioDelDia(fecha);
        OffsetDateTime fin = FechaColombia.finDelDia(fecha);

        return viajeRepository.findActivosEnRango(inicio, fin, EstadoViaje.CANCELADO).stream()
                .map(ViajeAdminResponse::from)
                .toList();
    }

    @Transactional
    public ViajeAdminResponse programarViaje(ProgramarViajeRequest req) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        if (req == null || isBlank(req.rutaId())) {
            detalles.put("rutaId", "Elige una ruta.");
        }
        if (req == null || isBlank(req.fecha())) {
            detalles.put("fecha", "Indica la fecha.");
        }
        if (req == null || isBlank(req.hora())) {
            detalles.put("hora", "Indica la hora.");
        }
        if (req == null || isBlank(req.busId())) {
            detalles.put("busId", "Elige un bus.");
        }
        if (req == null || isBlank(req.conductorId())) {
            detalles.put("conductorId", "Elige un conductor.");
        }
        if (!detalles.isEmpty()) {
            throw ApiException.badRequest("Revisa los datos para programar el viaje.", detalles);
        }

        LocalDate fecha = parsearFecha(req.fecha());
        LocalTime hora = parsearHora(req.hora());

        Integer idRuta = parsearId(req.rutaId(), "La ruta seleccionada no existe.");
        Integer idBus = parsearId(req.busId(), "El bus seleccionado no existe.");
        Integer idConductor = parsearId(req.conductorId(), "El conductor seleccionado no existe.");

        Ruta ruta = rutaRepository.findWithTerminalsByIdRuta(idRuta)
                .orElseThrow(() -> ApiException.notFound("La ruta seleccionada no existe."));
        // Bloqueo pesimista en orden determinista (Bus -> Conductor) para evitar deadlocks.
        Bus bus = busRepository.findByIdForUpdate(idBus)
                .orElseThrow(() -> ApiException.notFound("El bus seleccionado no existe."));
        Conductor conductor = conductorRepository.findByIdForUpdate(idConductor)
                .orElseThrow(() -> ApiException.notFound("El conductor seleccionado no existe."));

        if (!Boolean.TRUE.equals(ruta.getActiva())) {
            throw ApiException.badRequest("No se puede programar un viaje en una ruta inactiva.");
        }
        if (bus.getEstado() == EstadoBus.MANTENIMIENTO) {
            throw ApiException.badRequest("El bus seleccionado está en mantenimiento.");
        }
        if (bus.getEstado() == EstadoBus.INACTIVO) {
            throw ApiException.badRequest("El bus seleccionado está inactivo.");
        }
        if (!Boolean.TRUE.equals(conductor.getEstado())) {
            throw ApiException.badRequest("El conductor seleccionado está inactivo.");
        }

        OffsetDateTime salida = FechaColombia.enBogota(fecha, hora);
        OffsetDateTime llegada = salida.plusMinutes(ruta.getDuracion());
        if (!salida.isAfter(FechaColombia.ahora())) {
            throw ApiException.badRequest("La fecha y hora de salida ya pasaron.");
        }

        List<Viaje> crucesBus = viajeRepository.findSolapadosPorBus(
                bus.getIdBus(), salida, llegada, EstadoViaje.CANCELADO);
        if (!crucesBus.isEmpty()) {
            throw ApiException.conflict(
                    "CRUCE_BUS",
                    "El bus seleccionado ya tiene un viaje en ese horario.",
                    construirDetallesCruce(crucesBus.get(0), salida, llegada)
            );
        }

        List<Viaje> crucesConductor = viajeRepository.findSolapadosPorConductor(
                conductor.getIdConductor(), salida, llegada, EstadoViaje.CANCELADO);
        if (!crucesConductor.isEmpty()) {
            throw ApiException.conflict(
                    "CRUCE_CONDUCTOR",
                    "El conductor seleccionado ya tiene un viaje en ese horario.",
                    construirDetallesCruce(crucesConductor.get(0), salida, llegada)
            );
        }

        Viaje viaje = new Viaje();
        viaje.setRuta(ruta);
        viaje.setBus(bus);
        viaje.setConductor(conductor);
        viaje.setFechaSalida(salida);
        viaje.setFechaLlegada(llegada);
        viaje.setSillasLibres(bus.getCapacidad());
        viaje.setPrecio(ruta.getPrecioBase());
        viaje.setEstado(EstadoViaje.PROGRAMADO);

        Viaje guardado = viajeRepository.saveAndFlush(viaje);

        int capacidad = bus.getCapacidad();
        List<Silla> sillas = new ArrayList<>(capacidad);
        for (int num = 1; num <= capacidad; num++) {
            Silla silla = new Silla();
            silla.setViaje(guardado);
            silla.setNumSilla(num);
            silla.setEstado(EstadoSilla.LIBRE);
            sillas.add(silla);
        }
        sillaRepository.saveAll(sillas);

        return ViajeAdminResponse.from(guardado);
    }

    private Map<String, Object> construirDetallesCruce(
            Viaje conflicto,
            OffsetDateTime salida,
            OffsetDateTime llegada
    ) {
        List<Viaje> solapados = viajeRepository.findSolapados(salida, llegada, EstadoViaje.CANCELADO);
        Set<Integer> busesOcupados = solapados.stream()
                .map(v -> v.getBus().getIdBus())
                .collect(Collectors.toSet());
        Set<Integer> conductoresOcupados = solapados.stream()
                .map(v -> v.getConductor().getIdConductor())
                .collect(Collectors.toSet());

        List<Map<String, String>> busesLibres = busRepository.findAllByOrderByIdBusAsc().stream()
                .filter(b -> b.getEstado() != EstadoBus.MANTENIMIENTO && b.getEstado() != EstadoBus.INACTIVO)
                .filter(b -> !busesOcupados.contains(b.getIdBus()))
                .map(b -> Map.of(
                        "id", String.valueOf(b.getIdBus()),
                        "numero", b.getNumero()
                ))
                .toList();

        List<Map<String, String>> conductoresLibres = conductorRepository.findAllByOrderByIdConductorAsc().stream()
                .filter(c -> Boolean.TRUE.equals(c.getEstado()))
                .filter(c -> !conductoresOcupados.contains(c.getIdConductor()))
                .map(c -> Map.of(
                        "id", String.valueOf(c.getIdConductor()),
                        "nombre", c.getNombres() + " " + c.getApellidos()
                ))
                .toList();

        Map<String, Object> conflictoInfo = new LinkedHashMap<>();
        conflictoInfo.put("viajeId", String.valueOf(conflicto.getIdViaje()));
        conflictoInfo.put("salida", FechaColombia.toIso(conflicto.getFechaSalida()));
        conflictoInfo.put("llegada", FechaColombia.toIso(conflicto.getFechaLlegada()));

        Map<String, Object> detalles = new LinkedHashMap<>();
        detalles.put("conflicto", conflictoInfo);
        detalles.put("busesLibres", busesLibres);
        detalles.put("conductoresLibres", conductoresLibres);
        return detalles;
    }

    private void validarDatosRuta(RutaRequest req) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        if (req == null || isBlank(req.origen())) {
            detalles.put("origen", "Indica la ciudad de origen.");
        }
        if (req == null || isBlank(req.destino())) {
            detalles.put("destino", "Indica la ciudad de destino.");
        }
        if (req != null && !isBlank(req.origen()) && !isBlank(req.destino())
                && FechaColombia.normalizarTexto(req.origen()).equals(FechaColombia.normalizarTexto(req.destino()))) {
            detalles.put("destino", "El destino debe ser distinto al origen.");
        }
        if (req == null || req.duracionMin() == null || req.duracionMin() <= 0) {
            detalles.put("duracionMin", "La duración debe ser mayor que cero.");
        }
        if (req == null || req.precio() == null || req.precio() <= 0) {
            detalles.put("precio", "El precio debe ser mayor que cero.");
        }
        if (!detalles.isEmpty()) {
            throw ApiException.badRequest("Revisa los datos de la ruta.", detalles);
        }
    }

    private Terminal resolverTerminalPorCiudad(String ciudad) {
        String ciudadNorm = FechaColombia.normalizarTexto(ciudad);
        return terminalRepository.findAll().stream()
                .filter(t -> FechaColombia.normalizarTexto(t.getCiudad()).equals(ciudadNorm))
                .findFirst()
                .orElseGet(() -> {
                    Terminal terminal = new Terminal();
                    terminal.setNombre("Terminal de Transporte de " + ciudad);
                    terminal.setCiudad(ciudad);
                    terminal.setDireccion("Terminal principal de " + ciudad);
                    return terminalRepository.save(terminal);
                });
    }

    private static EstadoBus parsearEstadoBusSolicitado(CambiarEstadoRequest req) {
        String estadoNormalizado = normalizarEstadoSolicitado(req);
        return switch (estadoNormalizado) {
            case "DISPONIBLE" -> EstadoBus.DISPONIBLE;
            case "MANTENIMIENTO" -> EstadoBus.MANTENIMIENTO;
            case "INACTIVO" -> EstadoBus.INACTIVO;
            default -> throw ApiException.badRequest(
                    "El estado del bus debe ser disponible, mantenimiento o inactivo.",
                    Map.of("estado", "El estado del bus debe ser disponible, mantenimiento o inactivo.")
            );
        };
    }

    private static boolean parsearEstadoConductorSolicitado(CambiarEstadoRequest req) {
        String estadoNormalizado = normalizarEstadoSolicitado(req);
        return switch (estadoNormalizado) {
            case "DISPONIBLE" -> true;
            case "INACTIVO" -> false;
            default -> throw ApiException.badRequest(
                    "El estado del conductor debe ser disponible o inactivo.",
                    Map.of("estado", "El estado del conductor debe ser disponible o inactivo.")
            );
        };
    }

    private static String normalizarEstadoSolicitado(CambiarEstadoRequest req) {
        if (req == null || isBlank(req.estado())) {
            throw ApiException.badRequest(
                    "Indica el nuevo estado.",
                    Map.of("estado", "Indica el nuevo estado.")
            );
        }
        return req.estado().trim().toUpperCase(Locale.ROOT);
    }

    private static void validarSinViajesActivosNiProgramados(
            List<Viaje> viajesNoCancelados,
            OffsetDateTime ahora,
            String sujeto,
            String codigoEnRuta,
            String codigoProgramados
    ) {
        Viaje viajeEnRuta = null;
        OffsetDateTime finViajeEnRuta = null;
        int viajesProgramados = 0;

        for (Viaje viaje : viajesNoCancelados) {
            OffsetDateTime salida = viaje.getFechaSalida();
            OffsetDateTime finReal = calcularFechaFinReal(viaje);
            if (!salida.isAfter(ahora) && finReal.isAfter(ahora)) {
                if (viajeEnRuta == null || finReal.isAfter(finViajeEnRuta)) {
                    viajeEnRuta = viaje;
                    finViajeEnRuta = finReal;
                }
            } else if (salida.isAfter(ahora)) {
                viajesProgramados++;
            }
        }

        if (viajeEnRuta != null) {
            String horaFinTexto = formatearHoraFin(finViajeEnRuta, ahora);
            throw ApiException.conflict(
                    codigoEnRuta,
                    sujeto + " está en ruta en este momento y finaliza " + horaFinTexto + ".",
                    Map.of(
                            "viajeId", String.valueOf(viajeEnRuta.getIdViaje()),
                            "finalizaEn", FechaColombia.toIso(finViajeEnRuta)
                    )
            );
        }

        if (viajesProgramados > 0) {
            String plural = viajesProgramados == 1
                    ? "1 viaje programado pendiente."
                    : viajesProgramados + " viajes programados pendientes.";
            throw ApiException.conflict(
                    codigoProgramados,
                    sujeto + " tiene " + plural,
                    Map.of("viajesProgramados", viajesProgramados)
            );
        }
    }

    private static boolean tieneViajeEnCurso(List<Viaje> viajesNoCancelados, OffsetDateTime ahora) {
        return viajesNoCancelados.stream()
                .anyMatch(v -> !v.getFechaSalida().isAfter(ahora) && calcularFechaFinReal(v).isAfter(ahora));
    }

    private static int contarViajesDelDia(List<Viaje> viajesNoCancelados, LocalDate fecha) {
        OffsetDateTime inicio = FechaColombia.inicioDelDia(fecha);
        OffsetDateTime fin = FechaColombia.finDelDia(fecha);
        return (int) viajesNoCancelados.stream()
                .filter(v -> !v.getFechaSalida().isBefore(inicio) && v.getFechaSalida().isBefore(fin))
                .count();
    }

    private static OffsetDateTime calcularFechaFinReal(Viaje viaje) {
        if (viaje.getFechaLlegada() != null) {
            return viaje.getFechaLlegada();
        }
        Integer duracionMinutos = viaje.getRuta() != null ? viaje.getRuta().getDuracion() : null;
        if (duracionMinutos != null && duracionMinutos > 0) {
            return viaje.getFechaSalida().plusMinutes(duracionMinutos);
        }
        return viaje.getFechaSalida();
    }

    private static String formatearHoraFin(OffsetDateTime finReal, OffsetDateTime ahora) {
        var finEnBogota = finReal.atZoneSameInstant(FechaColombia.ZONE_BOGOTA);
        if (FechaColombia.aFechaLocal(finReal).equals(FechaColombia.aFechaLocal(ahora))) {
            return "a las " + finEnBogota.format(HORA_FIN_FORMATTER);
        }
        return "el " + finEnBogota.format(FECHA_HORA_FIN_FORMATTER);
    }

    private static BusResponse toBusResponse(Bus bus, boolean enViajeAhora) {
        String estadoTexto;
        if (bus.getEstado() == EstadoBus.MANTENIMIENTO) {
            estadoTexto = "mantenimiento";
        } else if (bus.getEstado() == EstadoBus.INACTIVO) {
            estadoTexto = "inactivo";
        } else if (enViajeAhora || bus.getEstado() == EstadoBus.EN_VIAJE) {
            estadoTexto = "en_viaje";
        } else {
            estadoTexto = "disponible";
        }
        return new BusResponse(
                String.valueOf(bus.getIdBus()),
                bus.getNumero(),
                bus.getPlaca(),
                bus.getCapacidad(),
                bus.getDistribucion(),
                estadoTexto
        );
    }

    private static ConductorResponse toConductorResponse(
            Conductor conductor,
            boolean enViajeAhora,
            int viajesHoy
    ) {
        String estadoTexto;
        if (!Boolean.TRUE.equals(conductor.getEstado())) {
            estadoTexto = "inactivo";
        } else if (enViajeAhora) {
            estadoTexto = "en_viaje";
        } else {
            estadoTexto = "disponible";
        }
        return new ConductorResponse(
                String.valueOf(conductor.getIdConductor()),
                conductor.getNombres(),
                conductor.getApellidos(),
                conductor.getNumeroLicencia(),
                estadoTexto,
                viajesHoy
        );
    }

    private static Integer parsearId(String idTexto, String mensajeNoEncontrado) {
        try {
            return Integer.valueOf(idTexto.trim());
        } catch (RuntimeException ex) {
            throw ApiException.notFound(mensajeNoEncontrado);
        }
    }

    private static LocalDate parsearFecha(String fechaTexto) {
        try {
            return LocalDate.parse(fechaTexto.trim());
        } catch (DateTimeParseException ex) {
            throw ApiException.badRequest("La fecha debe tener formato YYYY-MM-DD.");
        }
    }

    private static LocalTime parsearHora(String horaTexto) {
        try {
            return LocalTime.parse(horaTexto.trim());
        } catch (DateTimeParseException ex) {
            throw ApiException.badRequest("La hora debe tener formato HH:mm.");
        }
    }

    private static boolean isBlank(String texto) {
        return texto == null || texto.trim().isEmpty();
    }
}
