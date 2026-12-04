package com.transporte.reservas.dto;

import java.util.List;

public record CrearReservaRequest(
        String viajeId,
        List<Integer> sillas
) {
}
