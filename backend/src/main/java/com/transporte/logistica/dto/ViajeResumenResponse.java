package com.transporte.logistica.dto;

import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.Viaje;

public record ViajeResumenResponse(
        String id,
        String rutaId,
        String origen,
        String destino,
        String salida,
        String llegada,
        int duracionMin,
        long precio,
        String busNumero,
        int capacidad,
        int sillasLibres
) {
    public static ViajeResumenResponse from(Viaje v) {
        return new ViajeResumenResponse(
                String.valueOf(v.getIdViaje()),
                String.valueOf(v.getRuta().getIdRuta()),
                v.getRuta().getTerminalOrigen().getCiudad(),
                v.getRuta().getTerminalDestino().getCiudad(),
                FechaColombia.toIso(v.getFechaSalida()),
                FechaColombia.toIso(v.getFechaLlegada()),
                v.getRuta().getDuracion(),
                FechaColombia.aPesos(v.getPrecio()),
                v.getBus().getNumero(),
                v.getBus().getCapacidad(),
                v.getSillasLibres()
        );
    }
}
