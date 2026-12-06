package com.transporte.notificaciones;

/**
 * Datos planos para el correo de recuperación, publicados después del commit
 * de la transacción que crea el token.
 */
public record CorreoRecuperacion(
        String correoDestino,
        String nombre,
        String token
) {
}
