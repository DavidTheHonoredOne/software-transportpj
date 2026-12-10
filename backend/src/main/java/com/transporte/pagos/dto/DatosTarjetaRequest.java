package com.transporte.pagos.dto;

public record DatosTarjetaRequest(
        String numero,
        String nombre,
        String vence,
        String cvv,
        Integer cuotas
) {
}
