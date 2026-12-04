package com.transporte.logistica.dto;

public record ConductorResponse(
        String id,
        String nombres,
        String apellidos,
        String licencia,
        String estado,
        int viajesHoy
) {
}
