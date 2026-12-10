package com.transporte.common.idempotency;

import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UnsupportedEncodingException;
import java.nio.charset.Charset;
import java.nio.charset.IllegalCharsetNameException;
import java.nio.charset.StandardCharsets;
import java.nio.charset.UnsupportedCharsetException;

/**
 * Wrapper acotado que almacena el cuerpo de la petición en memoria (máximo 64 KB) para poder
 * calcular su hash SHA-256 antes de despachar al controlador sin consumir el stream definitivo.
 */
final class CachedBodyHttpServletRequest extends HttpServletRequestWrapper {

    static final int MAX_BODY_BYTES = 65_536;
    private static final int BUFFER_SIZE = 4_096;

    private final byte[] body;

    CachedBodyHttpServletRequest(HttpServletRequest request) throws IOException {
        super(request);
        this.body = leerCuerpoAcotado(request);
    }

    byte[] getCachedBody() {
        return body;
    }

    private static byte[] leerCuerpoAcotado(HttpServletRequest request) throws IOException {
        long contentLength = request.getContentLengthLong();
        if (contentLength > MAX_BODY_BYTES) {
            throw new PayloadTooLargeException();
        }

        int capacidadInicial = contentLength > 0
                ? (int) Math.min(contentLength, BUFFER_SIZE)
                : 1_024;

        ServletInputStream input = request.getInputStream();
        ByteArrayOutputStream out = new ByteArrayOutputStream(capacidadInicial);
        byte[] buffer = new byte[BUFFER_SIZE];
        int totalLeido = 0;
        int leidos;

        while ((leidos = input.read(buffer)) != -1) {
            totalLeido += leidos;
            if (totalLeido > MAX_BODY_BYTES) {
                throw new PayloadTooLargeException();
            }
            out.write(buffer, 0, leidos);
        }

        return out.toByteArray();
    }

    @Override
    public ServletInputStream getInputStream() {
        ByteArrayInputStream bais = new ByteArrayInputStream(body);
        return new ServletInputStream() {
            @Override
            public boolean isFinished() {
                return bais.available() == 0;
            }

            @Override
            public boolean isReady() {
                return true;
            }

            @Override
            public void setReadListener(ReadListener readListener) {
                // No usado en Servlet síncrono
            }

            @Override
            public int read() {
                return bais.read();
            }

            @Override
            public int read(byte[] b, int off, int len) {
                return bais.read(b, off, len);
            }
        };
    }

    @Override
    public BufferedReader getReader() throws IOException {
        String encoding = getCharacterEncoding();
        Charset charset = StandardCharsets.UTF_8;
        if (encoding != null && !encoding.isBlank()) {
            try {
                charset = Charset.forName(encoding);
            } catch (IllegalCharsetNameException | UnsupportedCharsetException ex) {
                UnsupportedEncodingException uee = new UnsupportedEncodingException(encoding);
                uee.initCause(ex);
                throw uee;
            }
        }
        return new BufferedReader(new InputStreamReader(getInputStream(), charset));
    }

    static final class PayloadTooLargeException extends RuntimeException {
        PayloadTooLargeException() {
            super("El cuerpo de la solicitud supera el límite de " + MAX_BODY_BYTES + " bytes.");
        }
    }
}
