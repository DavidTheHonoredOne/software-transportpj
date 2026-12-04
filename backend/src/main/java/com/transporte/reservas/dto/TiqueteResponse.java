package com.transporte.reservas.dto;

public record TiqueteResponse(
        String id,
        String codigo,
        int silla,
        PasajeroDto pasajero
) {
}
