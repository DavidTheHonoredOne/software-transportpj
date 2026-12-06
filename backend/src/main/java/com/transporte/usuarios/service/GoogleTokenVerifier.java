package com.transporte.usuarios.service;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.transporte.common.ApiException;
import java.util.Collections;

/**
 * Verifica criptográficamente un ID token real de Google.
 */
public class GoogleTokenVerifier {

    private final GoogleIdTokenVerifier verifier;

    public GoogleTokenVerifier(String googleClientId) {
        this.verifier = new GoogleIdTokenVerifier.Builder(
                new NetHttpTransport(),
                GsonFactory.getDefaultInstance())
                .setAudience(Collections.singletonList(googleClientId))
                .build();
    }

    public GooglePerfil verificar(String credencial) {
        try {
            GoogleIdToken idToken = verifier.verify(credencial);
            if (idToken == null) {
                throw ApiException.unauthorized("CREDENCIALES_INVALIDAS", "Google no confirmó tu identidad.");
            }

            GoogleIdToken.Payload payload = idToken.getPayload();
            String email = payload.getEmail();
            if (email == null || email.isBlank()) {
                throw ApiException.unauthorized("CREDENCIALES_INVALIDAS", "Google no confirmó tu identidad.");
            }

            Object emailVerified = payload.getEmailVerified();
            if (!Boolean.TRUE.equals(emailVerified)) {
                throw ApiException.unauthorized("CREDENCIALES_INVALIDAS", "Google no confirmó tu identidad.");
            }

            String nombres = valorTexto(payload.get("given_name"), "Usuario");
            String apellidos = valorTexto(payload.get("family_name"), "Google");
            return new GooglePerfil(email.trim().toLowerCase(java.util.Locale.ROOT), nombres, apellidos);
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw ApiException.unauthorized("CREDENCIALES_INVALIDAS", "Google no pudo confirmar tu identidad.");
        }
    }

    private static String valorTexto(Object valor, String porDefecto) {
        if (valor instanceof String texto && !texto.isBlank()) {
            return texto;
        }
        return porDefecto;
    }

    public record GooglePerfil(String correo, String nombres, String apellidos) {
    }
}
