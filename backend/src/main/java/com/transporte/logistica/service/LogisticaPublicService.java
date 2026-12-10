package com.transporte.logistica.service;

import com.transporte.common.ApiException;
import com.transporte.common.ExpiracionReservasHook;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.EstadoViaje;
import com.transporte.logistica.domain.Ruta;
import com.transporte.logistica.domain.Silla;
import com.transporte.logistica.domain.Viaje;
import com.transporte.logistica.dto.DisponibilidadDiaResponse;
import com.transporte.logistica.dto.MapaSillasResponse;
import com.transporte.logistica.dto.RutaResponse;
import com.transporte.logistica.dto.ViajeResumenResponse;
import com.transporte.logistica.repository.RutaRepository;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.logistica.repository.ViajeRepository;
import java.text.Collator;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LogisticaPublicService {

    private static final Locale LOCALE_ES = Locale.forLanguageTag("es-CO");

    private final RutaRepository rutaRepository;
    private final ViajeRepository viajeRepository;
    private final SillaRepository sillaRepository;
    private final ExpiracionReservasHook expiracionReservasHook;

    public LogisticaPublicService(
            RutaRepository rutaRepository,
            ViajeRepository viajeRepository,
            SillaRepository sillaRepository,
            ExpiracionReservasHook expiracionReservasHook
    ) {
        this.rutaRepository = rutaRepository;
        this.viajeRepository = viajeRepository;
        this.sillaRepository = sillaRepository;
        this.expiracionReservasHook = expiracionReservasHook;
    }

    @Transactional(readOnly = true)
    public List<String> listarCiudades() {
        Collator collator = Collator.getInstance(LOCALE_ES);
        Set<String> ciudades = new TreeSet<>(collator);
        for (Ruta ruta : rutaRepository.findByActivaTrueOrderByIdRutaAsc()) {
            ciudades.add(ruta.getTerminalOrigen().getCiudad());
            ciudades.add(ruta.getTerminalDestino().getCiudad());
        }
        return new ArrayList<>(ciudades);
    }

    @Transactional(readOnly = true)
    public List<RutaResponse> listarRutasActivas() {
        return rutaRepository.findByActivaTrueOrderByIdRutaAsc().stream()
                .map(RutaResponse::from)
                .toList();
    }

    @Transactional
    public List<ViajeResumenResponse> buscarViajes(String origen, String destino, String fechaTexto) {
        if (isBlank(origen) || isBlank(destino) || isBlank(fechaTexto)) {
            throw ApiException.badRequest("Indica origen, destino y fecha (YYYY-MM-DD).");
        }
        LocalDate fecha = parsearFecha(fechaTexto);
        expiracionReservasHook.liberarReservasExpiradas();

        OffsetDateTime ahora = FechaColombia.ahora();
        OffsetDateTime limiteCompra = ahora.plusMinutes(15);
        OffsetDateTime inicioDia = FechaColombia.inicioDelDia(fecha);
        OffsetDateTime finDia = FechaColombia.finDelDia(fecha);
        OffsetDateTime desde = inicioDia.isAfter(limiteCompra) ? inicioDia : limiteCompra;
        if (!desde.isBefore(finDia)) {
            return List.of();
        }

        String origNorm = FechaColombia.normalizarTexto(origen);
        String destNorm = FechaColombia.normalizarTexto(destino);

        return viajeRepository.findDisponiblesEnRango(desde, finDia, EstadoViaje.CANCELADO).stream()
                .filter(v -> !v.getFechaSalida().isBefore(limiteCompra))
                .filter(v -> FechaColombia.normalizarTexto(v.getRuta().getTerminalOrigen().getCiudad()).equals(origNorm)
                        && FechaColombia.normalizarTexto(v.getRuta().getTerminalDestino().getCiudad()).equals(destNorm))
                .map(ViajeResumenResponse::from)
                .toList();
    }

    @Transactional
    public List<DisponibilidadDiaResponse> consultarDisponibilidad(
            String origen,
            String destino,
            String desdeTexto,
            int diasSolicitados
    ) {
        if (isBlank(origen) || isBlank(destino) || isBlank(desdeTexto)) {
            throw ApiException.badRequest("Indica origen, destino y fecha inicial.");
        }
        LocalDate desdeFecha = parsearFecha(desdeTexto);
        int dias = Math.max(1, Math.min(diasSolicitados, 31));
        expiracionReservasHook.liberarReservasExpiradas();

        OffsetDateTime ahora = FechaColombia.ahora();
        OffsetDateTime limiteCompra = ahora.plusMinutes(15);
        OffsetDateTime rangoInicio = FechaColombia.inicioDelDia(desdeFecha);
        if (rangoInicio.isBefore(limiteCompra)) {
            rangoInicio = limiteCompra;
        }
        OffsetDateTime rangoFin = FechaColombia.finDelDia(desdeFecha.plusDays(dias - 1L));

        String origNorm = FechaColombia.normalizarTexto(origen);
        String destNorm = FechaColombia.normalizarTexto(destino);

        List<Viaje> viajes = rangoInicio.isBefore(rangoFin)
                ? viajeRepository.findDisponiblesEnRango(rangoInicio, rangoFin, EstadoViaje.CANCELADO).stream()
                        .filter(v -> !v.getFechaSalida().isBefore(limiteCompra))
                        .filter(v -> FechaColombia.normalizarTexto(v.getRuta().getTerminalOrigen().getCiudad()).equals(origNorm)
                                && FechaColombia.normalizarTexto(v.getRuta().getTerminalDestino().getCiudad()).equals(destNorm))
                        .toList()
                : List.of();

        Map<LocalDate, List<Viaje>> porDia = viajes.stream()
                .collect(Collectors.groupingBy(
                        v -> FechaColombia.aFechaLocal(v.getFechaSalida()),
                        LinkedHashMap::new,
                        Collectors.toList()
                ));

        List<DisponibilidadDiaResponse> respuesta = new ArrayList<>(dias);
        for (int i = 0; i < dias; i++) {
            LocalDate dia = desdeFecha.plusDays(i);
            List<Viaje> delDia = porDia.getOrDefault(dia, List.of());
            int conSillas = (int) delDia.stream().filter(v -> v.getSillasLibres() > 0).count();
            respuesta.add(new DisponibilidadDiaResponse(dia.toString(), delDia.size(), conSillas));
        }
        return respuesta;
    }

    @Transactional
    public ViajeResumenResponse obtenerViaje(String idTexto) {
        Integer idViaje = parsearIdViaje(idTexto);
        expiracionReservasHook.liberarReservasExpiradasPorViaje(idViaje);
        Viaje viaje = viajeRepository.findDetalleById(idViaje)
                .filter(v -> v.getEstado() != EstadoViaje.CANCELADO)
                .orElseThrow(() -> ApiException.notFound("Este viaje no existe."));
        return ViajeResumenResponse.from(viaje);
    }

    @Transactional
    public MapaSillasResponse obtenerMapaSillas(String idTexto) {
        Integer idViaje = parsearIdViaje(idTexto);
        expiracionReservasHook.liberarReservasExpiradasPorViaje(idViaje);
        Viaje viaje = viajeRepository.findDetalleById(idViaje)
                .filter(v -> v.getEstado() != EstadoViaje.CANCELADO)
                .orElseThrow(() -> ApiException.notFound("Este viaje no existe."));

        List<Integer> ocupadas = sillaRepository
                .findByViajeIdViajeAndEstadoNotOrderByNumSillaAsc(idViaje, EstadoSilla.LIBRE)
                .stream()
                .map(Silla::getNumSilla)
                .toList();

        return new MapaSillasResponse(
                String.valueOf(viaje.getIdViaje()),
                viaje.getBus().getCapacidad(),
                ocupadas
        );
    }

    private static LocalDate parsearFecha(String fechaTexto) {
        try {
            return LocalDate.parse(fechaTexto.trim());
        } catch (DateTimeParseException ex) {
            throw ApiException.badRequest("La fecha debe tener formato YYYY-MM-DD.");
        }
    }

    private static Integer parsearIdViaje(String idTexto) {
        try {
            return Integer.valueOf(idTexto);
        } catch (NumberFormatException ex) {
            throw ApiException.notFound("Este viaje no existe.");
        }
    }

    private static boolean isBlank(String texto) {
        return texto == null || texto.trim().isEmpty();
    }
}
