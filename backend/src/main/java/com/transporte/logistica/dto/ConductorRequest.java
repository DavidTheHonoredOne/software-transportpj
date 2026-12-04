package com.transporte.logistica.dto;

public record ConductorRequest(
        String nombres,
        String apellidos,
        String licencia,
        String documento,
        String telefono
) {
}
