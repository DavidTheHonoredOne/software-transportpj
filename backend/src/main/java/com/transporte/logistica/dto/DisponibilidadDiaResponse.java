package com.transporte.logistica.dto;

public record DisponibilidadDiaResponse(
        String fecha,
        int viajes,
        int conSillas
) {
}
