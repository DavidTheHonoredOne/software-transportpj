package com.transporte.notificaciones;

import static org.assertj.core.api.Assertions.assertThat;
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
import jakarta.mail.BodyPart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.util.Properties;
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
        assertThat(mensaje.getSubject()).isEqualTo("Restablece tu contraseña de Kamino");
        assertThat(mensaje.getAllRecipients()[0].toString()).isEqualTo(CORREO);
        assertThat(mensaje.getFrom()[0].toString()).isEqualTo("correo@kamino.test");

        String texto = contenido(mensaje, "text/plain");
        String html = contenido(mensaje, "text/html");
        assertThat(texto).contains(TOKEN).contains(FRAGMENTO_CUERPO);
        assertThat(html)
                .contains(TOKEN)
                .contains("Recupera tu contraseña de Kamino")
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
    void enlaceRecuperacionUsaFrontendUrlDeProduccionSinDobleBarra() {
        mailSenderDisponible = mailSender;
        ServicioCorreo servicio = new ServicioCorreo(
                provider,
                "smtp-relay.brevo.com",
                "kamino.notificaciones@gmail.com",
                "clave-prueba-test",
                "https://software-transportpj.vercel.app/"
        );

        servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN);

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());
        SimpleMailMessage mensaje = captor.getValue();
        assertThat(mensaje.getFrom()).isEqualTo("kamino.notificaciones@gmail.com");
        assertThat(mensaje.getText())
                .contains("https://software-transportpj.vercel.app/recuperar?token=" + TOKEN)
                .doesNotContain("vercel.app//recuperar");
    }

    private ServicioCorreo crearServicio(String host, String username, String password) {
        return new ServicioCorreo(provider, host, username, password, "http://localhost:5173");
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
