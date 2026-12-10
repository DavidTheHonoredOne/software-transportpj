package com.transporte.logistica.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record RutaRequest(
        @NotBlank(message = "Indica la ciudad de origen.")
        @Size(min = 2, max = 80, message = "El origen debe tener entre 2 y 80 caracteres.")
        @Pattern(regexp = "^[\\p{L}\\p{N} .'-]+$", message = "El origen contiene caracteres no permitidos.")
        String origen,

        @NotBlank(message = "Indica la ciudad de destino.")
        @Size(min = 2, max = 80, message = "El destino debe tener entre 2 y 80 caracteres.")
        @Pattern(regexp = "^[\\p{L}\\p{N} .'-]+$", message = "El destino contiene caracteres no permitidos.")
        String destino,

        @NotNull(message = "La duración debe ser mayor que cero.")
        @Positive(message = "La duración debe ser mayor que cero.")
        @Max(value = 10080, message = "La duración no puede superar 10080 minutos.")
        Integer duracionMin,

        @NotNull(message = "El precio debe ser mayor que cero.")
        @Positive(message = "El precio debe ser mayor que cero.")
        @Max(value = 9999999999L, message = "El precio supera el máximo permitido.")
        Long precio,

        Boolean activa
) {
}
