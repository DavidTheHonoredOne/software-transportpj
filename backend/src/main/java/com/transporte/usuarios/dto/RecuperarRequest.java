package com.transporte.usuarios.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RecuperarRequest(
        @NotBlank(message = "Escribe un correo válido.")
        @Size(max = 150, message = "El correo no puede superar 150 caracteres.")
        @Email(message = "Escribe un correo válido.")
        @Pattern(regexp = "^[^<>\\s]+@[^<>\\s]+\\.[^<>\\s]+$", message = "Escribe un correo válido.")
        String correo
) {
}
