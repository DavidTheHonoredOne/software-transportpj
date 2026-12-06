package com.transporte.common.idempotency;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.ErrorResponse;
import com.transporte.common.idempotency.IdempotencyService.ResultadoReclamo;
import com.transporte.usuarios.security.UsuarioAutenticado;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpMethod;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;

/**
 * Filtro transversal de idempotencia basado en el header {@code Idempotency-Key}.
 * Protege únicamente {@code POST /reservas}, {@code POST /pagos} y {@code POST /compras/:id/cancelar}
 * sin acoplarse al paquete {@code pagos}.
 */
@Component
public class IdempotencyFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(IdempotencyFilter.class);

    public static final String HEADER_KEY = "Idempotency-Key";
    public static final String HEADER_REPLAYED = "Idempotency-Replayed";
    private static final String HEADER_RETRY_AFTER = "Retry-After";
    private static final String JSON_UTF8_CONTENT_TYPE = "application/json;charset=UTF-8";
    private static final int MAX_KEY_LENGTH = 128;
    private static final int SC_UNPROCESSABLE_ENTITY = 422;
    private static final Pattern RUTA_CANCELAR = Pattern.compile("^/compras/[^/]{1,100}/cancelar$");

    private final IdempotencyService idempotencyService;
    private final ObjectMapper objectMapper;

    public IdempotencyFilter(IdempotencyService idempotencyService, ObjectMapper objectMapper) {
        this.idempotencyService = idempotencyService;
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!HttpMethod.POST.matches(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String ruta = normalizarRuta(request);
        if (!esRutaProtegida(ruta)) {
            filterChain.doFilter(request, response);
            return;
        }

        String rawKey = request.getHeader(HEADER_KEY);
        if (rawKey == null) {
            filterChain.doFilter(request, response);
            return;
        }

        UsuarioAutenticado usuario = obtenerUsuarioAutenticado();
        if (usuario == null) {
            filterChain.doFilter(request, response);
            return;
        }

        if (contieneCaracterControl(rawKey)) {
            escribirErrorKeyInvalida(response, "El encabezado no puede contener caracteres de control.");
            return;
        }

        String clave = rawKey.trim();
        if (clave.isEmpty() || clave.length() > MAX_KEY_LENGTH) {
            escribirErrorKeyInvalida(response, "Debe tener entre 1 y 128 caracteres.");
            return;
        }

        CachedBodyHttpServletRequest cachedRequest;
        try {
            cachedRequest = new CachedBodyHttpServletRequest(request);
        } catch (CachedBodyHttpServletRequest.PayloadTooLargeException ex) {
            escribirJson(
                    response,
                    HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE,
                    objectMapper.writeValueAsString(ErrorResponse.of(
                            "CARGA_DEMASIADO_GRANDE",
                            "El cuerpo de la solicitud supera el tamaño máximo permitido."
                    ))
            );
            return;
        }

        String metodo = HttpMethod.POST.name();
        String requestHash = calcularHash(usuario.idUsuario(), metodo, ruta, cachedRequest.getCachedBody());
        ResultadoReclamo reclamo = idempotencyService.reclamar(
                clave, usuario.idUsuario(), metodo, ruta, requestHash);

        switch (reclamo.estado()) {
            case CONFLICTO -> {
                escribirJson(
                        response,
                        HttpServletResponse.SC_CONFLICT,
                        objectMapper.writeValueAsString(ErrorResponse.of(
                                "IDEMPOTENCIA_CONFLICTO",
                                "La llave Idempotency-Key ya fue utilizada con una solicitud diferente."
                        ))
                );
                return;
            }
            case REPRODUCIR -> {
                response.setHeader(HEADER_REPLAYED, "true");
                escribirJson(response, reclamo.statusCode(), reclamo.responseBody());
                return;
            }
            case EN_PROGRESO -> {
                response.setHeader(HEADER_RETRY_AFTER, "1");
                escribirJson(
                        response,
                        HttpServletResponse.SC_CONFLICT,
                        objectMapper.writeValueAsString(ErrorResponse.of(
                                "IDEMPOTENCIA_EN_PROGRESO",
                                "Ya existe una solicitud en progreso con esta llave Idempotency-Key. Intenta nuevamente."
                        ))
                );
                return;
            }
            case RECLAMADA -> {
                // Continúa para ejecutar el controlador exactamente una vez.
            }
        }

        Long idRecord = reclamo.idRecord();
        ContentCachingResponseWrapper wrappedResponse = new ContentCachingResponseWrapper(response);
        boolean finalizado = false;
        boolean excepcionPropagada = false;
        try {
            filterChain.doFilter(cachedRequest, wrappedResponse);
            int status = wrappedResponse.getStatus();
            if (esRespuestaCacheable(status)) {
                String responseBody = new String(wrappedResponse.getContentAsByteArray(), StandardCharsets.UTF_8);
                try {
                    idempotencyService.completar(idRecord, status, responseBody);
                    finalizado = true;
                } catch (Exception ex) {
                    log.error(
                            "No se pudo persistir respuesta idempotente para idRecord={} clave '{}' en {} {} (status={}).",
                            idRecord, clave, metodo, ruta, status, ex
                    );
                    if (status < 400) {
                        finalizado = true;
                    }
                }
            }
        } catch (Throwable ex) {
            excepcionPropagada = true;
            throw ex;
        } finally {
            if (!finalizado) {
                try {
                    idempotencyService.liberarEnProgreso(idRecord);
                } catch (Exception ex) {
                    log.warn(
                            "No se pudo liberar registro de idempotencia en progreso para idRecord={} clave '{}' en {} {}.",
                            idRecord, clave, metodo, ruta, ex
                    );
                }
            }
            if (!excepcionPropagada) {
                wrappedResponse.copyBodyToResponse();
            }
        }
    }

    private void escribirErrorKeyInvalida(HttpServletResponse response, String detalle) throws IOException {
        escribirJson(
                response,
                HttpServletResponse.SC_BAD_REQUEST,
                objectMapper.writeValueAsString(ErrorResponse.of(
                        "DATOS_INVALIDOS",
                        "El encabezado Idempotency-Key es inválido.",
                        Map.of("Idempotency-Key", detalle)
                ))
        );
    }

    private static boolean contieneCaracterControl(String valor) {
        for (int i = 0; i < valor.length(); i++) {
            if (Character.isISOControl(valor.charAt(i))) {
                return true;
            }
        }
        return false;
    }

    private static boolean esRespuestaCacheable(int status) {
        return (status >= 200 && status < 300)
                || status == HttpServletResponse.SC_BAD_REQUEST
                || status == HttpServletResponse.SC_CONFLICT
                || status == HttpServletResponse.SC_GONE
                || status == SC_UNPROCESSABLE_ENTITY;
    }

    private static UsuarioAutenticado obtenerUsuarioAutenticado() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof UsuarioAutenticado usuario) {
            return usuario;
        }
        return null;
    }

    private static String normalizarRuta(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if (uri == null) {
            return "";
        }
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
            uri = uri.substring(contextPath.length());
        } else if (uri.startsWith("/api/")) {
            uri = uri.substring(4);
        }
        return uri;
    }

    private static boolean esRutaProtegida(String ruta) {
        return "/reservas".equals(ruta)
                || "/pagos".equals(ruta)
                || RUTA_CANCELAR.matcher(ruta).matches();
    }

    private static String calcularHash(Integer idUsuario, String metodo, String ruta, byte[] body) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            String prefijo = idUsuario + "|" + metodo + "|" + ruta + "|";
            digest.update(prefijo.getBytes(StandardCharsets.UTF_8));
            digest.update(body);
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 no disponible en la JVM", ex);
        }
    }

    private static void escribirJson(HttpServletResponse response, int status, String json) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(JSON_UTF8_CONTENT_TYPE);
        response.getWriter().write(json);
    }
}
