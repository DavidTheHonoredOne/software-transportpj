package com.transporte.reservas.dto;

public record CotizacionReembolsoResponse(
        long pagado,
        int porcentaje,
        long valor,
        long minutosParaSalida
) {
}
