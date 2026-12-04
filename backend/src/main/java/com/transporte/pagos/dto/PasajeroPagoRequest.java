package com.transporte.pagos.dto;

public record PasajeroPagoRequest(
        Integer silla,
        String nombre,
        String documento
) {
}
