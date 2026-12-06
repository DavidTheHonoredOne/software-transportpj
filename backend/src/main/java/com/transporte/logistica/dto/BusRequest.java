package com.transporte.logistica.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record BusRequest(
        @NotBlank(message = "Indica el número del bus.")
        @Size(max = 20, message = "El número del bus no puede superar 20 caracteres.")
        @Pattern(regexp = "^[A-Za-z0-9-]+$", message = "El número del bus solo puede contener letras, números o guiones.")
        String numero,

        @NotBlank(message = "Indica la placa del bus.")
        @Size(max = 15, message = "La placa no puede superar 15 caracteres.")
        @Pattern(regexp = "^[A-Za-z0-9-]+$", message = "La placa solo puede contener letras, números o guiones.")
        String placa,

        @NotNull(message = "La capacidad debe ser mayor que cero.")
        @Min(value = 1, message = "La capacidad debe estar entre 1 y 100 sillas.")
        @Max(value = 100, message = "La capacidad debe estar entre 1 y 100 sillas.")
        Integer capacidad
) {
}
