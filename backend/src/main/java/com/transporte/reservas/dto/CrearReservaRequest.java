package com.transporte.reservas.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CrearReservaRequest(
        @NotBlank(message = "Indica el viaje que deseas reservar.")
        @Size(max = 20, message = "El identificador del viaje es inválido.")
        String viajeId,

        @NotEmpty(message = "Elige al menos una silla.")
        @Size(max = 5, message = "Máximo 5 pasajeros por compra.")
        List<@NotNull(message = "Número de silla inválido.")
                @Min(value = 1, message = "Hay sillas que no existen.")
                @Max(value = 100, message = "Hay sillas que no existen.") Integer> sillas
) {
}
