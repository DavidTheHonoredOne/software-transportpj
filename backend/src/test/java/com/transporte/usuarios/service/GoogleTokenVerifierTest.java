package com.transporte.usuarios.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.transporte.common.ApiException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class GoogleTokenVerifierTest {

    private static final String CLIENT_ID = "cliente-prueba.apps.googleusercontent.com";
    private static final long EXPIRACION_FUTURA = 9999999999L;

    private final GoogleTokenVerifier verifier = new GoogleTokenVerifier(CLIENT_ID);

    @Test
    void rechazaCredencialSimulada() {
        assertCredencialInvalida("simulada");
    }

    @Test
    void rechazaJwtSinFirma() {
        String token = jwt(
                "{\"alg\":\"none\",\"typ\":\"JWT\"}",
                payload("https://cuenta-no-google.example", CLIENT_ID),
                "");
        assertCredencialInvalida(token);
    }

    @Test
    void rechazaTokenAlterado() {
        String token = jwt(
                "{\"alg\":\"RS256\",\"typ\":\"JWT\"}",
                payload("https://accounts.google.com", "otro-cliente.apps.googleusercontent.com"),
                "firma-invalida");
        assertCredencialInvalida(token);
    }

    private void assertCredencialInvalida(String credencial) {
        ApiException ex = assertThrows(ApiException.class, () -> verifier.verificar(credencial));
        assertThat(ex.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(ex.getCodigo()).isEqualTo("CREDENCIALES_INVALIDAS");
    }

    private static String payload(String emisor, String audiencia) {
        return "{\"iss\":\"" + emisor + "\","
                + "\"aud\":\"" + audiencia + "\","
                + "\"sub\":\"1234567890\","
                + "\"email\":\"atacante@kamino.test\","
                + "\"email_verified\":true,"
                + "\"exp\":" + EXPIRACION_FUTURA + "}";
    }

    private static String jwt(String header, String payload, String firma) {
        Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
        return encoder.encodeToString(header.getBytes(StandardCharsets.UTF_8))
                + "." + encoder.encodeToString(payload.getBytes(StandardCharsets.UTF_8))
                + "." + firma;
    }
}
