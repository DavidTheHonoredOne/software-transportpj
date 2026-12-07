package com.transporte.usuarios.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.HealthController;
import com.transporte.common.idempotency.IdempotencyFilter;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

class SecurityConfigCorsTest {

    @Test
    void corsSoportaFrontendUrlMultiplesOrigenesWildcardYSinBarraFinal() {
        SecurityConfig config = new SecurityConfig(
                null,
                null,
                new ObjectMapper(),
                "http://localhost:5173/, https://*.vercel.app/",
                "https://kamino.vercel.app/"
        );

        CorsConfigurationSource source = config.corsConfigurationSource();
        CorsConfiguration cors = source.getCorsConfiguration(new MockHttpServletRequest("OPTIONS", "/viajes"));

        assertThat(cors).isNotNull();
        assertThat(cors.getAllowedOriginPatterns())
                .containsExactly("http://localhost:5173", "https://*.vercel.app", "https://kamino.vercel.app");
        assertThat(cors.checkOrigin("http://localhost:5173")).isEqualTo("http://localhost:5173");
        assertThat(cors.checkOrigin("https://preview-123.vercel.app")).isEqualTo("https://preview-123.vercel.app");
        assertThat(cors.checkOrigin("https://kamino.vercel.app")).isEqualTo("https://kamino.vercel.app");
        assertThat(cors.checkOrigin("https://evil.example.com")).isNull();
        assertThat(cors.getAllowedMethods())
                .containsExactlyInAnyOrder("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS");
        assertThat(cors.getAllowedHeaders())
                .contains("Authorization", IdempotencyFilter.HEADER_KEY);
    }

    @Test
    void healthEndpointRespondeOk() {
        HealthController controller = new HealthController();
        assertThat(controller.health()).containsEntry("status", "ok");
    }
}
