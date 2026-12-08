package com.transporte.notificaciones;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import jakarta.mail.BodyPart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

class ServicioCorreoTest {

    private static final String CORREO = "usuario@kamino.test";
    private static final String NOMBRE = "Ana Pérez";
    private static final String TOKEN = "token-secreto-123";
    private static final String FRAGMENTO_CUERPO = "Abre este enlace";
    private static final String BREVO_API_KEY = "xkeysib-clave-secreta-brevo-999";

    private final ObjectMapper objectMapper = new ObjectMapper();
    private HttpServer brevoServer;

    private final JavaMailSender mailSender = mock(JavaMailSender.class);
    private JavaMailSender mailSenderDisponible;
    private final ObjectProvider<JavaMailSender> provider = new ObjectProvider<>() {
        @Override
        public JavaMailSender getObject(Object... args) {
            return mailSenderDisponible;
        }

        @Override
        public JavaMailSender getIfAvailable() {
            return mailSenderDisponible;
        }

        @Override
        public JavaMailSender getIfUnique() {
            return mailSenderDisponible;
        }

        @Override
        public JavaMailSender getObject() {
            return mailSenderDisponible;
        }
    };

    private ListAppender<ILoggingEvent> appender;
    private Logger logger;
    private Level nivelOriginal;

    @BeforeEach
    void capturarLogs() {
        logger = (Logger) LoggerFactory.getLogger(ServicioCorreo.class);
        nivelOriginal = logger.getLevel();
        logger.setLevel(Level.INFO);
        appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
    }

    @AfterEach
    void liberarLogs() {
        logger.detachAppender(appender);
        logger.setLevel(nivelOriginal);
        if (brevoServer != null) {
            brevoServer.stop(0);
            brevoServer = null;
        }
    }

    @Test
    void modoConsolaImprimeElContenidoCuandoNoHaySmtp() {
        ServicioCorreo servicio = crearServicio("", "", "");

        servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN);

        String logs = logs();
        assertThat(logs)
                .contains("[CORREO MODO CONSOLA]")
                .contains(CORREO)
                .contains(TOKEN)
                .contains(FRAGMENTO_CUERPO);
        verifyNoInteractions(mailSender);
    }

    @Test
    void enviaRecuperacionComoHtmlConSmtpConfigurado() throws Exception {
        mailSenderDisponible = mailSender;
        when(mailSender.createMimeMessage()).thenReturn(nuevoMensaje());
        ServicioCorreo servicio = crearServicio("smtp.kamino.test", "correo@kamino.test", "clave");

        servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN);

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(captor.capture());
        MimeMessage mensaje = captor.getValue();
        mensaje.saveChanges();
        assertThat(mensaje.getSubject()).isEqualTo("Recuperación de contraseña - Kamino");
        assertThat(mensaje.getAllRecipients()[0].toString()).isEqualTo(CORREO);
        assertThat(mensaje.getFrom()[0].toString()).contains("correo@kamino.test");
        assertThat(mensaje.getReplyTo()[0].toString()).contains("correo@kamino.test");

        String texto = contenido(mensaje, "text/plain");
        String html = contenido(mensaje, "text/html");
        assertThat(texto).contains(TOKEN).contains(FRAGMENTO_CUERPO);
        assertThat(html)
                .contains(TOKEN)
                .contains("Recupera tu contraseña de Kamino")
                .contains("Kamino")
                .contains("Transporte intermunicipal")
                .contains("SEGURIDAD")
                .contains("Restablecer mi contraseña")
                .contains("30 minutos")
                .contains("Uso único")
                .contains("http://localhost:5173/kamino-logo-email.png")
                .contains("#F8FAFC")
                .contains("#0E172A")
                .contains("#2563EB")
                .contains("recuperar?token=" + TOKEN);
        assertThat(logs()).contains("[CORREO ENVIADO]");
    }

    @Test
    void falloDeSmtpNoExponeElCuerpoNiElToken() {
        mailSenderDisponible = mailSender;
        when(mailSender.createMimeMessage()).thenReturn(nuevoMensaje());
        doThrow(new MailSendException("smtp caído"))
                .when(mailSender).send(any(MimeMessage.class));
        ServicioCorreo servicio = crearServicio("smtp.kamino.test", "correo@kamino.test", "clave");

        servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN);

        String logs = logs();
        assertThat(logs)
                .contains("Falló el envío")
                .contains(CORREO)
                .doesNotContain(TOKEN)
                .doesNotContain(FRAGMENTO_CUERPO)
                .doesNotContain("/recuperar?token=")
                .doesNotContain("[CORREO MODO CONSOLA]");
    }

    @Test
    void enlaceRecuperacionUsaFrontendUrlDeProduccionSinDobleBarra() throws Exception {
        mailSenderDisponible = mailSender;
        when(mailSender.createMimeMessage()).thenReturn(nuevoMensaje());
        ServicioCorreo servicio = new ServicioCorreo(
                provider,
                "smtp-relay.brevo.com",
                "kamino.notificaciones@gmail.com",
                "clave-prueba-test",
                "https://software-transportpj.vercel.app/"
        );

        servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN);

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender).send(captor.capture());
        MimeMessage mensaje = captor.getValue();
        mensaje.saveChanges();
        assertThat(mensaje.getFrom()[0].toString()).contains("kamino.notificaciones@gmail.com");
        assertThat(mensaje.getReplyTo()[0].toString()).contains("kamino.notificaciones@gmail.com");

        String texto = contenido(mensaje, "text/plain");
        String html = contenido(mensaje, "text/html");
        assertThat(texto)
                .contains("https://software-transportpj.vercel.app/recuperar?token=" + TOKEN)
                .doesNotContain("vercel.app//recuperar");
        assertThat(html)
                .contains("https://software-transportpj.vercel.app/recuperar?token=" + TOKEN)
                .contains("https://software-transportpj.vercel.app/kamino-logo-email.png")
                .doesNotContain("vercel.app//recuperar")
                .doesNotContain("vercel.app//kamino-logo-email.png");
    }

    @Test
    void brevoEnviaRecuperacionContrasenaPorHttpSinTocarJavaMailSender() throws Exception {
        mailSenderDisponible = mailSender;
        AtomicReference<String> metodo = new AtomicReference<>();
        AtomicReference<String> ruta = new AtomicReference<>();
        AtomicReference<String> apiKeyHeader = new AtomicReference<>();
        AtomicReference<String> contentTypeHeader = new AtomicReference<>();
        AtomicReference<String> acceptHeader = new AtomicReference<>();
        AtomicReference<JsonNode> payloadRecibido = new AtomicReference<>();

        String baseUrl = iniciarServidorBrevo(ex -> {
            metodo.set(ex.getRequestMethod());
            ruta.set(ex.getRequestURI().getPath());
            apiKeyHeader.set(ex.getRequestHeaders().getFirst("api-key"));
            contentTypeHeader.set(ex.getRequestHeaders().getFirst("Content-Type"));
            acceptHeader.set(ex.getRequestHeaders().getFirst("Accept"));
            payloadRecibido.set(leerJson(ex));
            responderJson(ex, 201, "{\"messageId\":\"<rec-2026@brevo.test>\"}");
        });

        ServicioCorreo servicio = crearServicioBrevo(baseUrl, "https://software-transportpj.vercel.app/");

        servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN);

        verifyNoInteractions(mailSender);
        assertThat(metodo.get()).isEqualTo("POST");
        assertThat(ruta.get()).isEqualTo("/smtp/email");
        assertThat(apiKeyHeader.get()).isEqualTo(BREVO_API_KEY);
        assertThat(contentTypeHeader.get()).isEqualTo("application/json");
        assertThat(acceptHeader.get()).isEqualTo("application/json");

        JsonNode json = payloadRecibido.get();
        assertThat(json.path("sender").path("name").asText()).isEqualTo("Kamino");
        assertThat(json.path("sender").path("email").asText()).isEqualTo("kamino.notificaciones@gmail.com");
        assertThat(json.path("to")).hasSize(1);
        assertThat(json.path("to").get(0).path("email").asText()).isEqualTo(CORREO);
        assertThat(json.path("subject").asText()).isEqualTo("Recuperación de contraseña - Kamino");
        assertThat(json.path("htmlContent").asText())
                .contains("Recupera tu contraseña de Kamino")
                .contains("Kamino")
                .contains("Transporte intermunicipal")
                .contains("SEGURIDAD")
                .contains("https://software-transportpj.vercel.app/recuperar?token=" + TOKEN)
                .contains("https://software-transportpj.vercel.app/kamino-logo-email.png")
                .contains("#F8FAFC")
                .contains("#0E172A")
                .contains("#2563EB")
                .doesNotContain("vercel.app//recuperar")
                .doesNotContain("vercel.app//kamino-logo-email.png");
        assertThat(json.path("textContent").asText())
                .contains(FRAGMENTO_CUERPO)
                .contains("https://software-transportpj.vercel.app/recuperar?token=" + TOKEN);
        assertThat(logs())
                .contains("[CORREO ENVIADO BREVO]")
                .doesNotContain(BREVO_API_KEY);
    }

    @Test
    void brevoEnviaComprobanteCompraPorHttpSinTocarJavaMailSender() throws Exception {
        mailSenderDisponible = mailSender;
        AtomicReference<String> metodo = new AtomicReference<>();
        AtomicReference<String> ruta = new AtomicReference<>();
        AtomicReference<String> apiKeyHeader = new AtomicReference<>();
        AtomicReference<JsonNode> payloadRecibido = new AtomicReference<>();

        String baseUrl = iniciarServidorBrevo(ex -> {
            metodo.set(ex.getRequestMethod());
            ruta.set(ex.getRequestURI().getPath());
            apiKeyHeader.set(ex.getRequestHeaders().getFirst("api-key"));
            payloadRecibido.set(leerJson(ex));
            responderJson(ex, 201, "{\"messageId\":\"<compra-2026@brevo.test>\"}");
        });

        ServicioCorreo servicio = crearServicioBrevo(baseUrl, "http://localhost:5173");

        servicio.enviarComprobanteCompra(comprobantePrueba());

        verifyNoInteractions(mailSender);
        assertThat(metodo.get()).isEqualTo("POST");
        assertThat(ruta.get()).isEqualTo("/smtp/email");
        assertThat(apiKeyHeader.get()).isEqualTo(BREVO_API_KEY);

        JsonNode json = payloadRecibido.get();
        assertThat(json.path("sender").path("name").asText()).isEqualTo("Kamino");
        assertThat(json.path("sender").path("email").asText()).isEqualTo("kamino.notificaciones@gmail.com");
        assertThat(json.path("to")).hasSize(1);
        assertThat(json.path("to").get(0).path("email").asText()).isEqualTo(CORREO);
        assertThat(json.path("subject").asText()).isEqualTo("Comprobante de compra Kamino - KAM-2026-0001");
        assertThat(json.path("htmlContent").asText())
                .contains("Comprobante de compra Kamino")
                .contains("Kamino")
                .contains("Transporte intermunicipal")
                .contains("COMPROBANTE")
                .contains("Compra confirmada")
                .contains("Total pagado")
                .contains("KAM-2026-0001")
                .contains("Pamplona")
                .contains("Bucaramanga")
                .contains("TIQ-001")
                .contains("http://localhost:5173/kamino-logo-email.png")
                .contains("#F8FAFC")
                .contains("#0E172A")
                .contains("#2563EB");
        assertThat(json.path("textContent").asText())
                .contains("KAM-2026-0001")
                .contains("Pamplona")
                .contains("Bucaramanga")
                .contains("TIQ-001")
                .contains("Total pagado");
        assertThat(logs())
                .contains("[CORREO ENVIADO BREVO]")
                .doesNotContain(BREVO_API_KEY);
    }

    @Test
    void brevoError401NoLanzaExcepcionNiExponeApiKeyCuerpoOToken() throws Exception {
        mailSenderDisponible = mailSender;
        String baseUrl = iniciarServidorBrevo(ex -> {
            leerJson(ex);
            responderJson(ex, 401,
                    "{\"code\":\"unauthorized\",\"message\":\"Key not found: " + BREVO_API_KEY + "\"}");
        });
        ServicioCorreo servicio = crearServicioBrevo(baseUrl, "http://localhost:5173");

        assertThatCode(() -> servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN))
                .doesNotThrowAnyException();

        verifyNoInteractions(mailSender);
        assertThat(logs())
                .contains("HTTP 401")
                .contains(CORREO)
                .doesNotContain(BREVO_API_KEY)
                .doesNotContain(TOKEN)
                .doesNotContain(FRAGMENTO_CUERPO)
                .doesNotContain("Recupera tu contraseña de Kamino")
                .doesNotContain("/recuperar?token=")
                .doesNotContain("[CORREO MODO CONSOLA]");
    }

    @Test
    void brevoError500NoLanzaExcepcionNiExponeApiKeyCuerpoOToken() throws Exception {
        mailSenderDisponible = mailSender;
        String baseUrl = iniciarServidorBrevo(ex -> {
            leerJson(ex);
            responderJson(ex, 500, "{\"code\":\"internal_error\",\"message\":\"Service unavailable\"}");
        });
        ServicioCorreo servicio = crearServicioBrevo(baseUrl, "http://localhost:5173");

        assertThatCode(() -> servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN))
                .doesNotThrowAnyException();
        assertThatCode(() -> servicio.enviarComprobanteCompra(comprobantePrueba()))
                .doesNotThrowAnyException();

        verifyNoInteractions(mailSender);
        assertThat(logs())
                .contains("HTTP 500")
                .contains(CORREO)
                .doesNotContain(BREVO_API_KEY)
                .doesNotContain(TOKEN)
                .doesNotContain(FRAGMENTO_CUERPO)
                .doesNotContain("/recuperar?token=")
                .doesNotContain("[CORREO MODO CONSOLA]");
    }

    @Test
    void escapaHtmlEnRecuperacionYComprobanteYConservaLaMarca() throws Exception {
        List<JsonNode> payloads = new ArrayList<>();
        String baseUrl = iniciarServidorBrevo(ex -> {
            payloads.add(leerJson(ex));
            responderJson(ex, 201, "{\"messageId\":\"<escape-2026@brevo.test>\"}");
        });
        ServicioCorreo servicio = crearServicioBrevo(baseUrl, "http://localhost:5173");
        String nombreMalicioso = "<script>alert(\"x\")</script>";
        String tokenMalicioso = "token<script>alert(1)</script>";

        servicio.enviarRecuperacionContrasena(CORREO, nombreMalicioso, tokenMalicioso);
        servicio.enviarComprobanteCompra(comprobanteMalicioso());

        assertThat(payloads).hasSize(2);

        String htmlRecuperacion = payloads.get(0).path("htmlContent").asText();
        assertThat(htmlRecuperacion)
                .contains("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;")
                .contains("token&lt;script&gt;alert(1)&lt;/script&gt;")
                .doesNotContain("<script>alert")
                .contains("Kamino")
                .contains("SEGURIDAD")
                .contains("http://localhost:5173/kamino-logo-email.png")
                .contains("#F8FAFC")
                .contains("#0E172A")
                .contains("#2563EB");

        String htmlComprobante = payloads.get(1).path("htmlContent").asText();
        assertThat(htmlComprobante)
                .contains("&lt;img src=x onerror=alert(1)&gt;")
                .contains("Pamplona &lt;script&gt;alert(1)&lt;/script&gt;")
                .contains("Bucaramanga &amp; Cía")
                .contains("&lt;i&gt;Pasajero&lt;/i&gt;")
                .contains("TIQ-&lt;b&gt;1&lt;/b&gt;")
                .doesNotContain("<script>alert(1)</script>")
                .doesNotContain("<img src=x onerror=alert(1)>")
                .doesNotContain("<i>Pasajero</i>")
                .doesNotContain("<b>Ana</b>")
                .contains("Kamino")
                .contains("COMPROBANTE")
                .contains("http://localhost:5173/kamino-logo-email.png")
                .contains("#F8FAFC")
                .contains("#0E172A")
                .contains("#2563EB");

        assertThat(payloads.get(0).path("textContent").asText())
                .contains(nombreMalicioso)
                .contains(tokenMalicioso);
    }

    private ServicioCorreo crearServicio(String host, String username, String password) {
        return new ServicioCorreo(provider, host, username, password, "http://localhost:5173");
    }

    private ServicioCorreo crearServicioBrevo(String baseUrl, String frontendUrl) {
        return new ServicioCorreo(
                provider,
                objectMapper,
                "smtp.kamino.test",
                "correo@kamino.test",
                "clave-smtp",
                frontendUrl,
                BREVO_API_KEY,
                baseUrl,
                "kamino.notificaciones@gmail.com",
                "Kamino"
        );
    }

    private String iniciarServidorBrevo(HttpHandler handler) throws IOException {
        brevoServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        brevoServer.createContext("/smtp/email", handler);
        brevoServer.start();
        return "http://127.0.0.1:" + brevoServer.getAddress().getPort();
    }

    private JsonNode leerJson(HttpExchange ex) throws IOException {
        byte[] bytes = ex.getRequestBody().readNBytes(65536);
        return objectMapper.readTree(new String(bytes, StandardCharsets.UTF_8));
    }

    private static void responderJson(HttpExchange ex, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = ex.getResponseBody()) {
            out.write(bytes);
        }
    }

    private static ComprobanteCompra comprobantePrueba() {
        return new ComprobanteCompra(
                CORREO,
                NOMBRE,
                "KAM-2026-0001",
                "Pamplona",
                "Bucaramanga",
                "2026-12-10T08:00:00-05:00",
                45000L,
                List.of("Silla 12 - Ana Pérez - Código TIQ-001")
        );
    }

    private static ComprobanteCompra comprobanteMalicioso() {
        return new ComprobanteCompra(
                CORREO,
                "<b>Ana</b>",
                "<img src=x onerror=alert(1)>",
                "Pamplona <script>alert(1)</script>",
                "Bucaramanga & Cía",
                "2026-12-10T08:00:00-05:00",
                45000L,
                List.of("Silla 1 - <i>Pasajero</i> - Código TIQ-<b>1</b>")
        );
    }

    private static MimeMessage nuevoMensaje() {
        return new MimeMessage(Session.getInstance(new Properties()));
    }

    private static String contenido(MimeMessage mensaje, String tipo) throws Exception {
        return contenido(mensaje.getContent(), tipo);
    }

    private static String contenido(Object contenido, String tipo) throws Exception {
        if (contenido instanceof MimeMultipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                BodyPart parte = multipart.getBodyPart(i);
                Object contenidoParte = parte.getContent();
                if (parte.isMimeType(tipo) && contenidoParte instanceof String texto) {
                    return texto;
                }
                String anidado = contenido(contenidoParte, tipo);
                if (anidado != null) {
                    return anidado;
                }
            }
        }
        return null;
    }

    private String logs() {
        StringBuilder texto = new StringBuilder();
        for (ILoggingEvent evento : appender.list) {
            texto.append(evento.getFormattedMessage()).append('\n');
        }
        return texto.toString();
    }
}
