package com.transporte.usuarios.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.ErrorResponse;
import com.transporte.common.idempotency.IdempotencyFilter;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final IdempotencyFilter idempotencyFilter;
    private final ObjectMapper objectMapper;
    private final List<String> allowedOriginPatterns;

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            IdempotencyFilter idempotencyFilter,
            ObjectMapper objectMapper,
            @Value("${app.cors.allowed-origins:}") String allowedOriginsCsv,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrlCsv
    ) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.idempotencyFilter = idempotencyFilter;
        this.objectMapper = objectMapper;
        this.allowedOriginPatterns = Stream.concat(
                        parsearOrigenes(allowedOriginsCsv),
                        parsearOrigenes(frontendUrlCsv)
                )
                .distinct()
                .toList();
    }

    @Bean
    public FilterRegistrationBean<IdempotencyFilter> idempotencyFilterRegistration(IdempotencyFilter filter) {
        FilterRegistrationBean<IdempotencyFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((req, res, authEx) ->
                                escribirError(res, HttpServletResponse.SC_UNAUTHORIZED,
                                        "NO_AUTENTICADO", "Tu sesión venció. Ingresa de nuevo."))
                        .accessDeniedHandler((req, res, accessEx) ->
                                escribirError(res, HttpServletResponse.SC_FORBIDDEN,
                                        "SIN_PERMISO", "Tu cuenta no tiene permiso para realizar esta acción."))
                )
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(
                                "/v3/api-docs/**",
                                "/swagger-ui/**",
                                "/swagger-ui.html"
                        ).permitAll()
                        .requestMatchers(
                                "/auth/login",
                                "/auth/registro",
                                "/auth/google",
                                "/auth/recuperar",
                                "/auth/restablecer",
                                "/auth/recuperar/validar"
                        ).permitAll()
                        .requestMatchers(HttpMethod.GET, "/health", "/ciudades", "/rutas", "/viajes/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/verificar-tiquete/**").permitAll()
                        .requestMatchers("/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(idempotencyFilter, JwtAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(allowedOriginPatterns);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", IdempotencyFilter.HEADER_KEY));
        config.setExposedHeaders(List.of("Authorization", IdempotencyFilter.HEADER_REPLAYED));
        config.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    private static Stream<String> parsearOrigenes(String csv) {
        if (csv == null || csv.isBlank()) {
            return Stream.empty();
        }
        return Arrays.stream(csv.split(","))
                .map(String::trim)
                .map(SecurityConfig::quitarBarrasFinales)
                .filter(s -> !s.isEmpty());
    }

    private static String quitarBarrasFinales(String origen) {
        int fin = origen.length();
        while (fin > 0 && origen.charAt(fin - 1) == '/') {
            fin--;
        }
        return origen.substring(0, fin);
    }

    private void escribirError(HttpServletResponse response, int status, String codigo, String mensaje)
            throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getWriter(), ErrorResponse.of(codigo, mensaje));
    }
}
