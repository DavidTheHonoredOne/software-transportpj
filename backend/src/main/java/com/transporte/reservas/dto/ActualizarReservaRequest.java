package com.transporte.reservas.dto;

import java.util.List;

public record ActualizarReservaRequest(
        List<Integer> sillas
) {
}
