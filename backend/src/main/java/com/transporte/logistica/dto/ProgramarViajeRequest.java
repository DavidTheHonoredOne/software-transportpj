package com.transporte.logistica.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ProgramarViajeRequest(
        @NotBlank(message = "Elige una ruta.")
        @Size(max = 20, message = "El identificador de ruta es inválido.")
        String rutaId,

        @NotBlank(message = "Indica la fecha.")
        @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$", message = "La fecha debe tener formato YYYY-MM-DD.")
        String fecha,

        @NotBlank(message = "Indica la hora.")
        @Pattern(regexp = "^\\d{2}:\\d{2}$", message = "La hora debe tener formato HH:mm.")
        String hora,

        @NotBlank(message = "Elige un bus.")
        @Size(max = 20, message = "El identificador de bus es inválido.")
        String busId,

        @NotBlank(message = "Elige un conductor.")
        @Size(max = 20, message = "El identificador de conductor es inválido.")
        String conductorId
) {
}
