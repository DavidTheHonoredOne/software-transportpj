package com.transporte.logistica.dto;

public record BusRequest(
        String numero,
        String placa,
        Integer capacidad
) {
}
