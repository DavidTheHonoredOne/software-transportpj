package com.transporte.usuarios.dto;

import jakarta.validation.constraints.Size;

public record GoogleLoginRequest(
        @Size(max = 4096, message = "La credencial excede el tamaño permitido.")
        String credencial
) {
}
