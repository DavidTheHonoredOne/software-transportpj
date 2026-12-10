package com.transporte.usuarios.dto;

import jakarta.validation.constraints.Size;

public record RestablecerRequest(
        @Size(max = 120, message = "El token excede la longitud máxima.")
        String token,
        @Size(max = 128, message = "La contraseña no puede superar 128 caracteres.")
        String contrasena
) {
}
