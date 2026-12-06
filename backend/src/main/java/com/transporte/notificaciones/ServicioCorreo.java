package com.transporte.notificaciones;

import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Envía correos reales cuando hay credenciales SMTP configuradas.
 * Si faltan, conserva el modo consola imprimiendo el contenido en los logs.
 */
@Service
public class ServicioCorreo {

    private static final Logger log = LoggerFactory.getLogger(ServicioCorreo.class);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String host;
    private final String username;
    private final String password;
    private final String remitente;
    private final String frontendUrl;

    public ServicioCorreo(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${spring.mail.host:}") String host,
            @Value("${spring.mail.username:}") String username,
            @Value("${spring.mail.password:}") String password,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl
    ) {
        this.mailSenderProvider = mailSenderProvider;
        this.host = host == null ? "" : host.trim();
        this.username = username == null ? "" : username.trim();
        this.password = password == null ? "" : password.trim();
        this.remitente = this.username;
        this.frontendUrl = quitarBarraFinal(frontendUrl);
    }

    public void enviarRecuperacionContrasena(String correoDestino, String nombre, String token) {
        String enlace = frontendUrl + "/recuperar?token=" + token;
        String saludo = isBlank(nombre) ? "Hola" : "Hola " + nombre.trim();
        String asunto = "Restablece tu contraseña de Kamino";
        String cuerpo = saludo + ",\n\n"
                + "Recibimos una solicitud para restablecer tu contraseña en Kamino.\n"
                + "Abre este enlace para crear una nueva contraseña:\n\n"
                + enlace + "\n\n"
                + "El enlace vence en 30 minutos. Si no solicitaste este cambio, ignora este mensaje.\n\n"
                + "Equipo Kamino";
        enviar(correoDestino, asunto, cuerpo);
    }

    public void enviarComprobanteCompra(ComprobanteCompra comprobante) {
        String nombre = isBlank(comprobante.nombreComprador())
                ? "cliente"
                : comprobante.nombreComprador().trim();
        StringBuilder cuerpo = new StringBuilder();
        cuerpo.append("Hola ").append(nombre).append(",\n\n")
                .append("Tu compra en Kamino fue confirmada. Este es tu comprobante:\n\n")
                .append("Código de compra: ").append(comprobante.codigoCompra()).append('\n')
                .append("Ruta: ").append(comprobante.origen())
                .append(" -> ").append(comprobante.destino()).append('\n')
                .append("Salida: ").append(comprobante.fechaSalida()).append('\n')
                .append("Total pagado: COP ").append(formatearPesos(comprobante.total())).append('\n')
                .append("\nPasajeros y tiquetes:\n");
        for (String detalle : comprobante.detalleTiquetes()) {
            cuerpo.append("- ").append(detalle).append('\n');
        }
        cuerpo.append("\nPresenta el código de tu tiquete al abordar.\n\nEquipo Kamino");

        enviar(comprobante.correoDestino(), "Comprobante de compra Kamino", cuerpo.toString());
    }

    private void enviar(String correoDestino, String asunto, String cuerpo) {
        if (isBlank(correoDestino)) {
            log.warn("[CORREO] No se envía '{}': el destinatario está vacío.", asunto);
            return;
        }
        if (!smtpConfigurado()) {
            registrarEnConsola(correoDestino, asunto, cuerpo);
            return;
        }

        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            registrarEnConsola(correoDestino, asunto, cuerpo);
            return;
        }

        try {
            SimpleMailMessage mensaje = new SimpleMailMessage();
            if (!remitente.isBlank()) {
                mensaje.setFrom(remitente);
            }
            mensaje.setTo(correoDestino.trim());
            mensaje.setSubject(asunto);
            mensaje.setText(cuerpo);
            mailSender.send(mensaje);
            log.info("[CORREO ENVIADO] '{}' a {}", asunto, correoDestino);
        } catch (Exception ex) {
            log.warn("[CORREO] Falló el envío a {}: {}. Se conserva el contenido en consola.",
                    correoDestino, ex.getMessage());
            registrarEnConsola(correoDestino, asunto, cuerpo);
        }
    }

    private boolean smtpConfigurado() {
        return !host.isBlank() && !username.isBlank() && !password.isBlank();
    }

    private static void registrarEnConsola(String correoDestino, String asunto, String cuerpo) {
        log.info("[CORREO MODO CONSOLA] Para: {}\nAsunto: {}\n{}", correoDestino, asunto, cuerpo);
    }

    private static String formatearPesos(long valor) {
        return String.format(Locale.forLanguageTag("es-CO"), "%,d", valor);
    }

    private static String quitarBarraFinal(String url) {
        String valor = url == null ? "" : url.trim();
        while (valor.endsWith("/")) {
            valor = valor.substring(0, valor.length() - 1);
        }
        return valor;
    }

    private static boolean isBlank(String texto) {
        return texto == null || texto.trim().isEmpty();
    }

    public record ComprobanteCompra(
            String correoDestino,
            String nombreComprador,
            String codigoCompra,
            String origen,
            String destino,
            String fechaSalida,
            long total,
            List<String> detalleTiquetes
    ) {
        public ComprobanteCompra {
            detalleTiquetes = detalleTiquetes == null ? List.of() : List.copyOf(detalleTiquetes);
        }
    }
}
