package com.transporte.logistica.dto;

import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.Ruta;

public record RutaResponse(
        String id,
        String origen,
        String destino,
        int duracionMin,
        long precio,
        boolean activa
) {
    public static RutaResponse from(Ruta r) {
        return new RutaResponse(
                String.valueOf(r.getIdRuta()),
                r.getTerminalOrigen().getCiudad(),
                r.getTerminalDestino().getCiudad(),
                r.getDuracion(),
                FechaColombia.aPesos(r.getPrecioBase()),
                Boolean.TRUE.equals(r.getActiva())
        );
    }
}
