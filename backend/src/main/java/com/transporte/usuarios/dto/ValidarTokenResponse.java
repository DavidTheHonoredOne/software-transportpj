package com.transporte.usuarios.dto;

/**
 * Respuesta del endpoint de prevalidación de token de recuperación.
 * Siempre devuelve HTTP 200: nunca revela si un token existe o no más allá
 * del motivo de invalidación, y nunca imprime el valor del token.
 */
public record ValidarTokenResponse(
        boolean valido,
        String motivo,
        String mensaje
) {
}