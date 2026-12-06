package com.transporte.reservas.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record ActualizarReservaRequest(
        @NotEmpty(message = "Elige al menos una silla.")
        @Size(max = 5, message = "Máximo 5 pasajeros por compra.")
        List<@NotNull(message = "Número de silla inválido.")
                @Min(value = 1, message = "Hay sillas que no existen.")
                @Max(value = 100, message = "Hay sillas que no existen.") Integer> sillas
) {
}
