package com.transporte.common;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.validation.ObjectError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ErrorResponse> handleApiException(ApiException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ErrorResponse.of(ex.getCodigo(), ex.getMessage(), ex.getDetalles()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            detalles.putIfAbsent(fieldError.getField(), fieldError.getDefaultMessage());
        }
        for (ObjectError objectError : ex.getBindingResult().getGlobalErrors()) {
            detalles.putIfAbsent(objectError.getObjectName(), objectError.getDefaultMessage());
        }
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of("DATOS_INVALIDOS", "Revisa los datos enviados.", detalles));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ErrorResponse> handleConstraintViolation(ConstraintViolationException ex) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        for (ConstraintViolation<?> violation : ex.getConstraintViolations()) {
            String path = violation.getPropertyPath() != null ? violation.getPropertyPath().toString() : "campo";
            int ultimoPunto = path.lastIndexOf('.');
            String campo = ultimoPunto >= 0 ? path.substring(ultimoPunto + 1) : path;
            detalles.putIfAbsent(campo, violation.getMessage());
        }
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of("DATOS_INVALIDOS", "Revisa los datos enviados.", detalles));
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<ErrorResponse> handleMethodValidation(HandlerMethodValidationException ex) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        ex.getParameterValidationResults().forEach(result -> {
            String nombre = result.getMethodParameter().getParameterName();
            String clave = nombre != null ? nombre : "parametro";
            result.getResolvableErrors().forEach(err ->
                    detalles.putIfAbsent(clave, err.getDefaultMessage() != null ? err.getDefaultMessage() : "Valor inválido.")
            );
        });
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of("DATOS_INVALIDOS", "Revisa los datos enviados.", detalles));
    }

    @ExceptionHandler({
        HttpMessageNotReadableException.class,
        MethodArgumentTypeMismatchException.class,
        MissingServletRequestParameterException.class,
        HttpMediaTypeNotSupportedException.class
    })
    public ResponseEntity<ErrorResponse> handleBadRequest(Exception ex) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of("DATOS_INVALIDOS", "La solicitud tiene parámetros inválidos o incompletos."));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponse> handleNotFound(NoResourceFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.of("NO_ENCONTRADO", "El recurso solicitado no existe."));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorResponse> handleMethodNotAllowed(HttpRequestMethodNotSupportedException ex) {
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                .body(ErrorResponse.of("METODO_NO_PERMITIDO", "El método HTTP no está permitido para esta ruta."));
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleAuthentication(AuthenticationException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(ErrorResponse.of("NO_AUTENTICADO", "Tu sesión venció. Ingresa de nuevo."));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ErrorResponse.of("SIN_PERMISO", "No tienes permiso para realizar esta acción."));
    }

    @ExceptionHandler(PessimisticLockingFailureException.class)
    public ResponseEntity<ErrorResponse> handlePessimisticLockingFailure(PessimisticLockingFailureException ex) {
        log.warn("Conflicto de concurrencia al adquirir bloqueo pesimista: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ErrorResponse.of(
                        "CONFLICTO_CONCURRENCIA",
                        "La operación está en conflicto con otra solicitud simultánea. Intenta nuevamente."
                ));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleDataIntegrity(DataIntegrityViolationException ex) {
        String msg = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause().getMessage() : ex.getMessage();
        String lower = msg != null ? msg.toLowerCase() : "";

        if (lower.contains("excl_viaje_bus_horario")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(ErrorResponse.of("CRUCE_BUS", "El bus seleccionado ya tiene un viaje en ese horario."));
        }
        if (lower.contains("excl_viaje_conductor_horario")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(ErrorResponse.of("CRUCE_CONDUCTOR", "El conductor seleccionado ya tiene un viaje en ese horario."));
        }
        if (lower.contains("uq_tiquete_silla_activo")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(ErrorResponse.of("SILLA_OCUPADA", "Alguna de las sillas ya fue tomada por otra persona."));
        }
        if (lower.contains("uq_usuario_correo")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(ErrorResponse.of("CORREO_REGISTRADO", "Ya existe una cuenta con ese correo."));
        }
        if (lower.contains("uq_usuario_documento")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(ErrorResponse.of("DATOS_INVALIDOS", "Ya existe una cuenta con ese número de documento."));
        }
        if (lower.contains("uq_ruta_origen_destino")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(ErrorResponse.of("RUTA_DUPLICADA", "Ya existe una ruta con ese origen y destino."));
        }
        if (lower.contains("uq_bus_numero") || lower.contains("uq_bus_placa")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(ErrorResponse.of("BUS_DUPLICADO", "Ya existe un bus con ese número o placa."));
        }

        log.warn("Violación de integridad de datos no mapeada: {}", msg);
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ErrorResponse.of("DATOS_INVALIDOS", "Conflicto con las reglas de integridad de los datos."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleUnexpected(Exception ex) {
        log.error("Error inesperado en la API", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ErrorResponse.of("ERROR_INTERNO", "Ocurrió un error inesperado en el servidor."));
    }
}
