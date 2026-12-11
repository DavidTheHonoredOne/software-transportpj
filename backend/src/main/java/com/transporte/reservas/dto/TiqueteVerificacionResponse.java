package com.transporte.reservas.dto;

import com.transporte.logistica.dto.ViajeResumenResponse;

public record TiqueteVerificacionResponse(
        boolean valido,
        String codigoCompra,
        ViajeResumenResponse viaje,
        int silla,
        PasajeroDto pasajero,
        String estado
) {
}