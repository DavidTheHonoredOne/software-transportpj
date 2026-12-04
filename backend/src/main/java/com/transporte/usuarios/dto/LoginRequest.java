package com.transporte.usuarios.dto;

import jakarta.validation.constraints.NotBlank;

public record LoginRequest(
        @NotBlank(message = "Escribe tu correo.")
        String correo,
        @NotBlank(message = "Escribe tu contraseña.")
        String contrasena
) {
}
