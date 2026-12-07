package com.transporte.notificaciones;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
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
                .contains(TOKEN);
        verify(mailSender, never()).send(any(SimpleMailMessage.class));
    }

    @Test
    void enviaConSmtpConfigurado() {
        mailSenderDisponible = mailSender;
        ServicioCorreo servicio = crearServicio("smtp.kamino.test", "correo@kamino.test", "clave");

        servicio.enviarRecuperacionContrasena(CORREO, NOMBRE, TOKEN);

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());
        SimpleMailMessage mensaje = captor.getValue();
        assertThat(mensaje.getTo()).containsExactly(CORREO);
        assertThat(mensaje.getSubject()).isEqualTo("Restablece tu contraseña de Kamino");
        assertThat(mensaje.getText()).contains(TOKEN).contains(FRAGMENTO_CUERPO);
        assertThat(mensaje.getFrom()).isEqualTo("correo@kamino.test");
        assertThat(logs()).contains("[CORREO ENVIADO]");
    }

    @Test
    void falloDeSmtpNoExponeElCuerpoNiElToken() {
        mailSenderDisponible = mailSender;
        doThrow(new MailSendException("smtp caído"))
                .when(mailSender).send(any(SimpleMailMessage.class));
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

    private String logs() {
        StringBuilder texto = new StringBuilder();
        for (ILoggingEvent evento : appender.list) {
            texto.append(evento.getFormattedMessage()).append('\n');
        }
        return texto.toString();
    }
}
