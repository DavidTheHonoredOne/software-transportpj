package com.transporte.common;

import java.util.Collections;
import java.util.Map;
import org.springframework.http.HttpStatus;

/**
 * Excepción de negocio que se serializa al formato estándar de error definido en docs/api.md.
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String codigo;
    private final Map<String, Object> detalles;

    public ApiException(HttpStatus status, String codigo, String mensaje) {
        this(status, codigo, mensaje, Collections.emptyMap());
    }

    public ApiException(HttpStatus status, String codigo, String mensaje, Map<String, Object> detalles) {
        super(mensaje);
        this.status = status;
        this.codigo = codigo;
        this.detalles = detalles != null ? detalles : Collections.emptyMap();
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCodigo() {
        return codigo;
    }

    public Map<String, Object> getDetalles() {
        return detalles;
    }

    public static ApiException badRequest(String mensaje) {
        return new ApiException(HttpStatus.BAD_REQUEST, "DATOS_INVALIDOS", mensaje);
    }

    public static ApiException badRequest(String mensaje, Map<String, Object> detalles) {
        return new ApiException(HttpStatus.BAD_REQUEST, "DATOS_INVALIDOS", mensaje, detalles);
    }

    public static ApiException unauthorized(String codigo, String mensaje) {
        return new ApiException(HttpStatus.UNAUTHORIZED, codigo, mensaje);
    }

    public static ApiException forbidden(String mensaje) {
        return new ApiException(HttpStatus.FORBIDDEN, "SIN_PERMISO", mensaje);
    }

    public static ApiException notFound(String mensaje) {
        return new ApiException(HttpStatus.NOT_FOUND, "NO_ENCONTRADO", mensaje);
    }

    public static ApiException conflict(String codigo, String mensaje) {
        return new ApiException(HttpStatus.CONFLICT, codigo, mensaje);
    }

    public static ApiException conflict(String codigo, String mensaje, Map<String, Object> detalles) {
        return new ApiException(HttpStatus.CONFLICT, codigo, mensaje, detalles);
    }

    public static ApiException gone(String codigo, String mensaje) {
        return new ApiException(HttpStatus.GONE, codigo, mensaje);
    }
}
