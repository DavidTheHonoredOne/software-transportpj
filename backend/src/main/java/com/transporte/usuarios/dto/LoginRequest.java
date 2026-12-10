package com.transporte.usuarios.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
        @NotBlank(message = "Escribe tu correo.")
        @Size(max = 150, message = "El correo no puede superar 150 caracteres.")
        String correo,
        @NotBlank(message = "Escribe tu contraseña.")
        @Size(max = 128, message = "La contraseña no puede superar 128 caracteres.")
        String contrasena
) {
}
