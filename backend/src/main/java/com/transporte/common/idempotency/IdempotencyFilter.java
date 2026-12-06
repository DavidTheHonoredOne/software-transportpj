package com.transporte.common.idempotency;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.ErrorResponse;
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
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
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

    public static final String HEADER_KEY = "Idempotency-Key";
    public static final String HEADER_REPLAYED = "Idempotency-Replayed";
    private static final int MAX_KEY_LENGTH = 128;
    private static final Pattern RUTA_CANCELAR = Pattern.compile("^/compras/[^/]+/cancelar$");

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

        String clave = rawKey.trim();
        if (clave.isEmpty() || clave.length() > MAX_KEY_LENGTH) {
            escribirJson(
                    response,
                    HttpServletResponse.SC_BAD_REQUEST,
                    objectMapper.writeValueAsString(ErrorResponse.of(
                            "DATOS_INVALIDOS",
                            "El encabezado Idempotency-Key debe tener entre 1 y 128 caracteres.",
                            Map.of("Idempotency-Key", "Longitud inválida.")
                    ))
            );
            return;
        }

        UsuarioAutenticado usuario = obtenerUsuarioAutenticado();
        if (usuario == null) {
            filterChain.doFilter(request, response);
            return;
        }

        CachedBodyHttpServletRequest cachedRequest = new CachedBodyHttpServletRequest(request);
        String requestHash = calcularHash(usuario.idUsuario(), HttpMethod.POST.name(), ruta, cachedRequest.getCachedBody());

        Optional<IdempotencyRecord> existenteOpt = idempotencyService.buscarVigente(
                clave, usuario.idUsuario(), HttpMethod.POST.name(), ruta);

        if (existenteOpt.isPresent()) {
            IdempotencyRecord record = existenteOpt.get();
            if (!record.getRequestHash().equals(requestHash)) {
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
            response.setHeader(HEADER_REPLAYED, "true");
            escribirJson(response, record.getStatusCode(), record.getResponseBody());
            return;
        }

        ContentCachingResponseWrapper wrappedResponse = new ContentCachingResponseWrapper(response);
        try {
            filterChain.doFilter(cachedRequest, wrappedResponse);
            int status = wrappedResponse.getStatus();
            if (status >= 200 && status < 500) {
                String responseBody = new String(wrappedResponse.getContentAsByteArray(), StandardCharsets.UTF_8);
                idempotencyService.guardar(
                        clave,
                        usuario.idUsuario(),
                        HttpMethod.POST.name(),
                        ruta,
                        requestHash,
                        status,
                        responseBody
                );
            }
        } finally {
            wrappedResponse.copyBodyToResponse();
        }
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
        while (uri.length() > 1 && uri.endsWith("/")) {
            uri = uri.substring(0, uri.length() - 1);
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
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(json);
    }
}
