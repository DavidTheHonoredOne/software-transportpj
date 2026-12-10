package com.transporte.logistica.dto;

public record BusResponse(
        String id,
        String numero,
        String placa,
        int capacidad,
        String distribucion,
        String estado
) {
}
