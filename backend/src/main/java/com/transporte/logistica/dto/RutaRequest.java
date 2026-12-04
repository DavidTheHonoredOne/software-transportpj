package com.transporte.logistica.dto;

public record RutaRequest(
        String origen,
        String destino,
        Integer duracionMin,
        Long precio,
        Boolean activa
) {
}
