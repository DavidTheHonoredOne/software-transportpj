package com.transporte.common;

import java.util.Collections;
import java.util.Map;

/**
 * Cuerpo estándar de respuesta de error según docs/api.md: { codigo, mensaje, detalles }.
 */
public record ErrorResponse(
        String codigo,
        String mensaje,
        Map<String, Object> detalles
) {
    public ErrorResponse {
        detalles = detalles != null ? detalles : Collections.emptyMap();
    }

    public static ErrorResponse of(String codigo, String mensaje) {
        return new ErrorResponse(codigo, mensaje, Collections.emptyMap());
    }

    public static ErrorResponse of(String codigo, String mensaje, Map<String, Object> detalles) {
        return new ErrorResponse(codigo, mensaje, detalles);
    }
}
