package com.transporte.usuarios.dto;

public record SesionResponse(
        String token,
        UsuarioResponse usuario
) {
}
