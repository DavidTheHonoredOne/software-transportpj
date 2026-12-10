package com.transporte.logistica.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ConductorRequest(
        @NotBlank(message = "Indica los nombres del conductor.")
        @Size(min = 2, max = 100, message = "Los nombres deben tener entre 2 y 100 caracteres.")
        @Pattern(regexp = "^[\\p{L}\\p{N} .'-]+$", message = "Los nombres contienen caracteres no permitidos.")
        String nombres,

        @NotBlank(message = "Indica los apellidos del conductor.")
        @Size(min = 2, max = 100, message = "Los apellidos deben tener entre 2 y 100 caracteres.")
        @Pattern(regexp = "^[\\p{L}\\p{N} .'-]+$", message = "Los apellidos contienen caracteres no permitidos.")
        String apellidos,

        @NotBlank(message = "Indica la licencia de conducción.")
        @Size(max = 50, message = "La licencia no puede superar 50 caracteres.")
        @Pattern(regexp = "^[A-Za-z0-9 -]+$", message = "La licencia contiene caracteres no permitidos.")
        String licencia,

        @Size(max = 30, message = "El documento no puede superar 30 caracteres.")
        @Pattern(regexp = "^$|^[A-Za-z0-9-]{3,30}$", message = "El documento contiene caracteres no permitidos.")
        String documento,

        @Size(max = 20, message = "El teléfono no puede superar 20 caracteres.")
        @Pattern(regexp = "^$|^[0-9 +()-]{7,20}$", message = "Escribe un teléfono válido.")
        String telefono
) {
}
