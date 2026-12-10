package com.transporte.logistica.dto;

import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.Viaje;

public record ViajeAdminResponse(
        String id,
        String rutaId,
        String origen,
        String destino,
        String salida,
        String llegada,
        String busId,
        String busNumero,
        String conductorId,
        String conductorNombre
) {
    public static ViajeAdminResponse from(Viaje v) {
        return new ViajeAdminResponse(
                String.valueOf(v.getIdViaje()),
                String.valueOf(v.getRuta().getIdRuta()),
                v.getRuta().getTerminalOrigen().getCiudad(),
                v.getRuta().getTerminalDestino().getCiudad(),
                FechaColombia.toIso(v.getFechaSalida()),
                FechaColombia.toIso(v.getFechaLlegada()),
                String.valueOf(v.getBus().getIdBus()),
                v.getBus().getNumero(),
                String.valueOf(v.getConductor().getIdConductor()),
                v.getConductor().getNombres() + " " + v.getConductor().getApellidos()
        );
    }
}
