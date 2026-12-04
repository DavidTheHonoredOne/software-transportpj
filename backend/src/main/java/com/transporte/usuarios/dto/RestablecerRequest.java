package com.transporte.usuarios.dto;

public record RestablecerRequest(
        String token,
        String contrasena
) {
}
