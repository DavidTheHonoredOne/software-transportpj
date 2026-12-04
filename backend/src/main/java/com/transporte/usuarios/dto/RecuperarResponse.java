package com.transporte.usuarios.dto;

public record RecuperarResponse(
        String correoEnmascarado,
        int venceEnMinutos
) {
}
