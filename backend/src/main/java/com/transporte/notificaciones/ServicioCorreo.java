package com.transporte.notificaciones;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.mail.internet.MimeMessage;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

/**
 * Envía correos reales por API HTTP de Brevo (HTTPS 443) o por SMTP cuando hay credenciales configuradas.
 * Si faltan ambos, conserva el modo consola imprimiendo el contenido en los logs.
 */
@Service
public class ServicioCorreo {

    private static final Logger log = LoggerFactory.getLogger(ServicioCorreo.class);
    private static final String BREVO_BASE_URL_DEFECTO = "https://api.brevo.com/v3";
    private static final String FROM_EMAIL_DEFECTO = "kamino.notificaciones@gmail.com";
    private static final String FROM_NAME_DEFECTO = "Kamino";
    private static final Duration TIMEOUT_CONEXION = Duration.ofSeconds(10);
    private static final Duration TIMEOUT_PETICION = Duration.ofSeconds(15);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String host;
    private final String username;
    private final String password;
    private final String remitente;
    private final String frontendUrl;
    private final String brevoApiKey;
    private final String brevoBaseUrl;
    private final String fromEmail;
    private final String fromName;

    public ServicioCorreo(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            String host,
            String username,
            String password,
            String frontendUrl
    ) {
        this(
                mailSenderProvider,
                new ObjectMapper(),
                host,
                username,
                password,
                frontendUrl,
                "",
                BREVO_BASE_URL_DEFECTO,
                isBlank(username) ? FROM_EMAIL_DEFECTO : username.trim(),
                FROM_NAME_DEFECTO
        );
    }

    @Autowired
    public ServicioCorreo(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            ObjectMapper objectMapper,
            @Value("${spring.mail.host:}") String host,
            @Value("${spring.mail.username:}") String username,
            @Value("${spring.mail.password:}") String password,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl,
            @Value("${app.correo.brevo.api-key:}") String brevoApiKey,
            @Value("${app.correo.brevo.base-url:" + BREVO_BASE_URL_DEFECTO + "}") String brevoBaseUrl,
            @Value("${app.correo.from-email:" + FROM_EMAIL_DEFECTO + "}") String fromEmail,
            @Value("${app.correo.from-name:" + FROM_NAME_DEFECTO + "}") String fromName
    ) {
        this.mailSenderProvider = mailSenderProvider;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT_CONEXION)
                .build();
        this.host = host == null ? "" : host.trim();
        this.username = username == null ? "" : username.trim();
        this.password = password == null ? "" : password.trim();
        this.remitente = this.username;
        this.frontendUrl = quitarBarraFinal(frontendUrl);
        this.brevoApiKey = brevoApiKey == null ? "" : brevoApiKey.trim();
        this.brevoBaseUrl = isBlank(brevoBaseUrl)
                ? BREVO_BASE_URL_DEFECTO
                : quitarBarraFinal(brevoBaseUrl);
        this.fromEmail = !isBlank(fromEmail)
                ? fromEmail.trim()
                : (!this.username.isBlank() ? this.username : FROM_EMAIL_DEFECTO);
        this.fromName = isBlank(fromName) ? FROM_NAME_DEFECTO : fromName.trim();
    }

    public void enviarRecuperacionContrasena(String correoDestino, String nombre, String token) {
        String enlace = frontendUrl + "/recuperar?token=" + token;
        String nombreMostrar = isBlank(nombre) ? "cliente" : nombre.trim();
        String asunto = "Recuperación de contraseña - Kamino";
        String textoPlano = construirRecuperacionTextoPlano(nombreMostrar, enlace);
        String cuerpoHtml = construirRecuperacionHtml(nombreMostrar, enlace);
        enviar(correoDestino, asunto, cuerpoHtml, true, textoPlano);
    }

    private static String construirRecuperacionTextoPlano(String nombre, String enlace) {
        return "Hola " + nombre + ",\n\n"
                + "Recibimos una solicitud para restablecer tu contraseña en Kamino.\n"
                + "Abre este enlace para crear una nueva contraseña:\n\n"
                + enlace + "\n\n"
                + "El enlace vence en 30 minutos. Si no solicitaste este cambio, ignora este mensaje.\n\n"
                + "Equipo Kamino";
    }

    private String construirRecuperacionHtml(String nombre, String enlace) {
        String plantilla = """
                <!DOCTYPE html>
                <html lang="es">
                <head>
                  <meta charset="UTF-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1.0">
                  <meta name="color-scheme" content="light only">
                  <meta name="supported-color-schemes" content="light only">
                  <title>Recupera tu contraseña de Kamino</title>
                  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
                  <style>
                    @media only screen and (max-width: 620px) {
                      .kamino-card { width: 100% !important; border-radius: 0 !important; }
                      .kamino-pad { padding: 22px 18px !important; }
                      .kamino-header { padding: 20px 18px 0 !important; }
                      .kamino-title { font-size: 22px !important; line-height: 29px !important; }
                      .kamino-brand-sub { display: none !important; }
                    }
                  </style>
                </head>
                <body style="margin:0; padding:0; background-color:#F8FAFC; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%;">
                  <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent;">
                    Restablece tu contraseña de Kamino. El enlace vence en 30 minutos.
                  </div>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                         style="background-color:#F8FAFC;">
                    <tr>
                      <td align="center" style="padding:28px 12px;">
                        <table role="presentation" class="kamino-card" width="600" cellpadding="0" cellspacing="0"
                               border="0" style="width:100%; max-width:600px; background-color:#FFFFFF;
                               border-radius:16px; overflow:hidden; box-shadow:0 10px 30px rgba(14,23,42,0.10);
                               font-family:'Manrope','Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;
                               color:#0E172A;">
                          <tr>
                            <td style="background-color:#0E172A; padding:0;">
                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                  <td height="4" style="background-color:#2563EB; font-size:0; line-height:0;">&nbsp;</td>
                                  <td width="34%" height="4" style="background-color:#F97316; font-size:0; line-height:0;">&nbsp;</td>
                                </tr>
                              </table>
                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                  <td class="kamino-header" style="padding:22px 28px 0;">
                                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                      <tr>
                                        <td width="50" valign="middle">
                                          <img src="{{LOGO}}" width="38" height="38" alt="Kamino"
                                               style="display:block; width:38px; height:38px; border:0; outline:none;
                                                      text-decoration:none; border-radius:8px;">
                                        </td>
                                        <td valign="middle" style="padding-left:12px;">
                                          <div style="font-size:22px; line-height:25px; font-weight:800; color:#FFFFFF;
                                                      letter-spacing:-0.4px;">Kamino</div>
                                          <div class="kamino-brand-sub" style="font-size:10px; line-height:15px;
                                                      color:#94A3B8; letter-spacing:1.4px; text-transform:uppercase;">
                                            Transporte intermunicipal
                                          </div>
                                        </td>
                                        <td align="right" valign="middle">
                                          <span style="display:inline-block; background-color:#1E3A8A; color:#DBEAFE;
                                                       padding:6px 11px; border-radius:999px; font-size:10px;
                                                       line-height:12px; font-weight:700; letter-spacing:1.1px;">
                                            SEGURIDAD
                                          </span>
                                        </td>
                                      </tr>
                                    </table>
                                  </td>
                                </tr>
                                <tr>
                                  <td class="kamino-header" style="padding:24px 28px 28px;">
                                    <h1 class="kamino-title" style="margin:0 0 8px; font-size:26px; line-height:33px;
                                                font-weight:800; color:#FFFFFF; letter-spacing:-0.6px;">
                                      Recupera tu contraseña
                                    </h1>
                                    <p style="margin:0; font-size:13px; line-height:20px; color:#CBD5E1;">
                                      Te ayudamos a volver a tu cuenta de forma segura.
                                    </p>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <tr>
                            <td class="kamino-pad" style="padding:30px 28px 28px;">
                              <p style="margin:0 0 10px; font-size:16px; line-height:24px; color:#0E172A;">
                                Hola <strong>{{NOMBRE}}</strong>,
                              </p>
                              <p style="margin:0 0 24px; font-size:14px; line-height:22px; color:#475569;">
                                Recibimos una solicitud para restablecer la contraseña de tu cuenta en Kamino.
                                Si fuiste tú, crea una nueva contraseña con el botón de abajo.
                              </p>

                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                  <td align="center" style="padding:0 0 24px;">
                                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                                      <tr>
                                        <td align="center" bgcolor="#2563EB"
                                            style="border-radius:12px; box-shadow:0 8px 18px rgba(37,99,235,0.24);">
                                          <a href="{{ENLACE}}" target="_blank"
                                             style="display:inline-block; padding:15px 34px; font-size:15px;
                                                    line-height:18px; font-weight:700; color:#FFFFFF;
                                                    text-decoration:none; letter-spacing:0.2px;">
                                            Restablecer mi contraseña
                                          </a>
                                        </td>
                                      </tr>
                                    </table>
                                  </td>
                                </tr>
                              </table>

                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                                     style="background-color:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px;">
                                <tr>
                                  <td style="padding:16px 18px 6px;">
                                    <span style="display:inline-block; background-color:#DBEAFE; color:#2563EB;
                                                 padding:5px 9px; border-radius:999px; font-size:10px;
                                                 line-height:12px; font-weight:700; letter-spacing:1px;">
                                      DETALLES DE SEGURIDAD
                                    </span>
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:12px 18px 0; font-size:13px; line-height:21px; color:#334155;">
                                    <strong style="color:#0E172A;">Vigencia:</strong> el enlace vence en 30 minutos.<br>
                                    <strong style="color:#0E172A;">Uso único:</strong> solo puede utilizarse una vez.<br>
                                    <strong style="color:#0E172A;">Enlace de respaldo:</strong>
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:8px 18px 0;">
                                    <div style="background-color:#FFFFFF; border:1px solid #E2E8F0; border-radius:8px;
                                                padding:10px 12px; font-size:12px; line-height:18px;
                                                color:#2563EB; word-break:break-all;">{{ENLACE}}</div>
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:14px 18px 16px; font-size:12px; line-height:19px; color:#64748B;">
                                    <strong style="color:#0E172A;">Consejo:</strong> Kamino nunca te pedirá tu
                                    contraseña por correo. Si no solicitaste este cambio, ignora este mensaje.
                                  </td>
                                </tr>
                              </table>

                              <p style="margin:24px 0 0; font-size:14px; line-height:22px; color:#0E172A;">
                                Un saludo,<br><strong>Equipo Kamino</strong>
                              </p>
                            </td>
                          </tr>
                          <tr>
                            <td style="background-color:#0E172A; padding:20px 28px; text-align:center;">
                              <p style="margin:0 0 8px; font-size:12px; line-height:18px; color:#CBD5E1;">
                                Kamino · Transporte intermunicipal
                              </p>
                              <p style="margin:0; font-size:11px; line-height:17px; color:#64748B;">
                                © 2026 Kamino · Proyecto académico · Universidad de Pamplona
                              </p>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """;

        return plantilla
                .replace("{{LOGO}}", escaparHtml(frontendUrl + "/kamino-logo-email.png"))
                .replace("{{NOMBRE}}", escaparHtml(nombre))
                .replace("{{ENLACE}}", escaparHtml(enlace));
    }

    public void enviarComprobanteCompra(ComprobanteCompra comprobante) {
        String nombre = isBlank(comprobante.nombreComprador())
                ? "cliente"
                : comprobante.nombreComprador().trim();
        String cuerpo = construirComprobanteHtml(comprobante, nombre);
        String textoPlano = construirComprobanteTextoPlano(comprobante, nombre);
        String codigo = isBlank(comprobante.codigoCompra()) ? "" : " - " + comprobante.codigoCompra().trim();
        String asunto = "Comprobante de compra Kamino" + codigo;
        enviar(comprobante.correoDestino(), asunto, cuerpo, true, textoPlano);
    }

    private String construirComprobanteTextoPlano(ComprobanteCompra comprobante, String nombre) {
        StringBuilder texto = new StringBuilder();
        texto.append("Hola ").append(nombre).append(",\n\n")
                .append("Tu compra en Kamino fue confirmada.\n\n")
                .append("Código de compra: ").append(valorOComodin(comprobante.codigoCompra())).append('\n')
                .append("Ruta: ").append(valorOComodin(comprobante.origen()))
                .append(" -> ").append(valorOComodin(comprobante.destino())).append('\n')
                .append("Salida: ").append(valorOComodin(formatearFecha(comprobante.fechaSalida()))).append('\n')
                .append("Total pagado: COP ").append(formatearPesos(comprobante.total())).append("\n\n")
                .append("Pasajeros y tiquetes:\n");
        if (comprobante.detalleTiquetes() == null || comprobante.detalleTiquetes().isEmpty()) {
            texto.append("- Sin tiquetes asociados.\n");
        } else {
            for (String detalle : comprobante.detalleTiquetes()) {
                String[] partes = separarDetalle(detalle);
                String silla = valorOComodin(partes[0]);
                String pasajero = valorOComodin(partes[1]);
                String codigo = valorOComodin(partes[2]);
                texto.append("- Silla ").append(silla)
                        .append(" | Pasajero: ").append(pasajero)
                        .append(" | Código: ").append(codigo)
                        .append('\n');
            }
        }
        texto.append("\nPresenta el código de tu tiquete al abordar. También puedes consultar tu compra desde tu cuenta en Kamino.\n\n")
                .append("Equipo Kamino");
        return texto.toString();
    }

    private String construirComprobanteHtml(ComprobanteCompra comprobante, String nombre) {
        StringBuilder filas = new StringBuilder();
        int indice = 0;
        for (String detalle : comprobante.detalleTiquetes()) {
            String[] partes = separarDetalle(detalle);
            String silla = partes[0];
            String pasajero = partes[1];
            String codigo = partes[2];
            String fondo = indice % 2 == 0 ? "#FFFFFF" : "#F8FAFC";
            filas.append("<tr style=\"background-color:").append(fondo).append(";\">")
                    .append("<td class=\"kamino-table-cell\" style=\"padding:13px 10px; ")
                    .append("border-bottom:1px solid #E2E8F0; font-size:13px; font-weight:700; ")
                    .append("color:#0E172A; text-align:center; white-space:nowrap;\">")
                    .append(escaparHtml(silla.isEmpty() ? "—" : silla)).append("</td>")
                    .append("<td class=\"kamino-table-cell\" style=\"padding:13px 10px; ")
                    .append("border-bottom:1px solid #E2E8F0; font-size:13px; color:#0E172A; ")
                    .append("word-break:break-word;\">")
                    .append(escaparHtml(pasajero.isEmpty() ? "—" : pasajero)).append("</td>")
                    .append("<td class=\"kamino-table-cell\" style=\"padding:13px 10px; ")
                    .append("border-bottom:1px solid #E2E8F0; font-size:12px; font-weight:600; ")
                    .append("color:#2563EB; word-break:break-all;\">")
                    .append(escaparHtml(codigo.isEmpty() ? "—" : codigo)).append("</td></tr>");
            indice++;
        }
        if (filas.isEmpty()) {
            filas.append("<tr><td colspan=\"3\" style=\"padding:16px; text-align:center; ")
                    .append("font-size:13px; color:#64748B;\">Sin tiquetes asociados.</td></tr>");
        }

        String plantilla = """
                <!DOCTYPE html>
                <html lang="es">
                <head>
                  <meta charset="UTF-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1.0">
                  <meta name="color-scheme" content="light only">
                  <meta name="supported-color-schemes" content="light only">
                  <title>Comprobante de compra Kamino</title>
                  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800&family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
                  <style>
                    @media only screen and (max-width: 620px) {
                      .kamino-card { width: 100% !important; border-radius: 0 !important; }
                      .kamino-pad { padding: 22px 18px !important; }
                      .kamino-header { padding: 20px 18px 0 !important; }
                      .kamino-title { font-size: 23px !important; line-height: 30px !important; }
                      .kamino-brand-sub { display: none !important; }
                      .kamino-total { font-size: 20px !important; line-height: 26px !important; }
                      .kamino-table-cell { padding: 11px 7px !important; font-size: 12px !important; }
                    }
                  </style>
                </head>
                <body style="margin:0; padding:0; background-color:#F8FAFC; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%;">
                  <div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent;">
                    Tu compra en Kamino fue confirmada. Código {{CODIGO}}.
                  </div>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                         style="background-color:#F8FAFC;">
                    <tr>
                      <td align="center" style="padding:28px 12px;">
                        <table role="presentation" class="kamino-card" width="600" cellpadding="0" cellspacing="0"
                               border="0" style="width:100%; max-width:600px; background-color:#FFFFFF;
                               border-radius:16px; overflow:hidden; box-shadow:0 10px 30px rgba(14,23,42,0.10);
                               font-family:'Manrope','Plus Jakarta Sans','Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;
                               color:#0E172A;">
                          <tr>
                            <td style="background-color:#0E172A; padding:0;">
                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                  <td height="4" style="background-color:#2563EB; font-size:0; line-height:0;">&nbsp;</td>
                                  <td width="34%" height="4" style="background-color:#F97316; font-size:0; line-height:0;">&nbsp;</td>
                                </tr>
                              </table>
                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                  <td class="kamino-header" style="padding:22px 28px 0;">
                                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                      <tr>
                                        <td width="50" valign="middle">
                                          <img src="{{LOGO}}" width="38" height="38" alt="Kamino"
                                               style="display:block; width:38px; height:38px; border:0; outline:none;
                                                      text-decoration:none; border-radius:8px;">
                                        </td>
                                        <td valign="middle" style="padding-left:12px;">
                                          <div style="font-size:22px; line-height:25px; font-weight:800; color:#FFFFFF;
                                                      letter-spacing:-0.4px;">Kamino</div>
                                          <div class="kamino-brand-sub" style="font-size:10px; line-height:15px;
                                                      color:#94A3B8; letter-spacing:1.4px; text-transform:uppercase;">
                                            Transporte intermunicipal
                                          </div>
                                        </td>
                                        <td align="right" valign="middle">
                                          <span style="display:inline-block; background-color:#1E3A8A; color:#DBEAFE;
                                                       padding:6px 11px; border-radius:999px; font-size:10px;
                                                       line-height:12px; font-weight:700; letter-spacing:1.1px;">
                                            COMPROBANTE
                                          </span>
                                        </td>
                                      </tr>
                                    </table>
                                  </td>
                                </tr>
                                <tr>
                                  <td class="kamino-header" style="padding:24px 28px 28px;">
                                    <span style="display:inline-block; background-color:#ECFDF3; color:#05603A;
                                                 padding:5px 10px; border-radius:999px; font-size:10px;
                                                 line-height:12px; font-weight:700; letter-spacing:1px;">
                                      PAGO APROBADO
                                    </span>
                                    <h1 class="kamino-title" style="margin:14px 0 8px; font-size:26px; line-height:33px;
                                                font-weight:800; color:#FFFFFF; letter-spacing:-0.6px;">
                                      Compra confirmada
                                    </h1>
                                    <p style="margin:0; font-size:13px; line-height:20px; color:#CBD5E1;">
                                      Tu pago fue aprobado y tus tiquetes ya están listos.
                                    </p>
                                  </td>
                                </tr>
                              </table>
                            </td>
                          </tr>
                          <tr>
                            <td class="kamino-pad" style="padding:30px 28px 28px;">
                              <p style="margin:0 0 10px; font-size:16px; line-height:24px; color:#0E172A;">
                                Hola <strong>{{NOMBRE}}</strong>,
                              </p>
                              <p style="margin:0 0 24px; font-size:14px; line-height:22px; color:#475569;">
                                Gracias por viajar con Kamino. Este es el resumen de tu compra:
                              </p>

                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                                     style="background-color:#F8FAFC; border:1px solid #E2E8F0; border-radius:14px;">
                                <tr>
                                  <td style="padding:20px 20px 0;">
                                    <span style="display:inline-block; background-color:#DBEAFE; color:#2563EB;
                                                 padding:5px 9px; border-radius:999px; font-size:10px;
                                                 line-height:12px; font-weight:700; letter-spacing:1px;">
                                      CÓDIGO DE COMPRA
                                    </span>
                                    <div style="margin-top:9px; font-size:22px; line-height:28px; font-weight:800;
                                                color:#0E172A; letter-spacing:0.4px;">{{CODIGO}}</div>
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:18px 20px 0; font-size:10px; line-height:14px; font-weight:700;
                                             color:#64748B; letter-spacing:1.2px; text-transform:uppercase;">
                                    Ruta
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:4px 20px 0; font-size:16px; line-height:23px; font-weight:700;
                                             color:#0E172A;">
                                    {{ORIGEN}} <span style="color:#2563EB;">&rarr;</span> {{DESTINO}}
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:16px 20px 0; font-size:10px; line-height:14px; font-weight:700;
                                             color:#64748B; letter-spacing:1.2px; text-transform:uppercase;">
                                    Salida
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:4px 20px 0; font-size:14px; line-height:21px; color:#334155;">
                                    {{SALIDA}}
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:20px;">
                                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                                           border="0" style="background-color:#FFF7ED; border:1px solid #FED7AA;
                                           border-radius:12px;">
                                      <tr>
                                        <td style="padding:14px 16px; font-size:13px; line-height:18px;
                                                   font-weight:700; color:#9A3412;">
                                          Total pagado
                                        </td>
                                        <td align="right" class="kamino-total" style="padding:14px 16px; font-size:22px;
                                                                 line-height:28px; font-weight:800; color:#F97316;">
                                          COP {{TOTAL}}
                                        </td>
                                      </tr>
                                    </table>
                                  </td>
                                </tr>
                              </table>

                              <p style="margin:26px 0 10px; font-size:12px; line-height:16px; font-weight:800;
                                        color:#2563EB; letter-spacing:1px; text-transform:uppercase;">
                                Pasajeros y tiquetes
                              </p>
                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                                     style="border-collapse:collapse; border:1px solid #E2E8F0;
                                     border-radius:12px; overflow:hidden;">
                                <tr style="background-color:#0E172A;">
                                  <th align="center" style="padding:11px 8px; font-size:10px; color:#FFFFFF;
                                                            font-weight:700; letter-spacing:1px;">SILLA</th>
                                  <th align="left" style="padding:11px 8px; font-size:10px; color:#FFFFFF;
                                                          font-weight:700; letter-spacing:1px;">PASAJERO</th>
                                  <th align="left" style="padding:11px 8px; font-size:10px; color:#FFFFFF;
                                                          font-weight:700; letter-spacing:1px;">CÓDIGO</th>
                                </tr>
                                {{FILAS}}
                              </table>

                              <p style="margin:18px 0 0; font-size:13px; line-height:20px; color:#475569;">
                                Presenta el código de tu tiquete al abordar. También puedes consultar tu compra
                                desde tu cuenta en Kamino.
                              </p>
                              <p style="margin:24px 0 0; font-size:14px; line-height:22px; color:#0E172A;">
                                Buen viaje,<br><strong>Equipo Kamino</strong>
                              </p>
                            </td>
                          </tr>
                          <tr>
                            <td style="background-color:#0E172A; padding:20px 28px; text-align:center;">
                              <p style="margin:0 0 8px; font-size:12px; line-height:18px; color:#CBD5E1;">
                                Kamino · Transporte intermunicipal
                              </p>
                              <p style="margin:0; font-size:11px; line-height:17px; color:#64748B;">
                                © 2026 Kamino · Proyecto académico · Universidad de Pamplona
                              </p>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """;

        return plantilla
                .replace("{{LOGO}}", escaparHtml(frontendUrl + "/kamino-logo-email.png"))
                .replace("{{NOMBRE}}", escaparHtml(nombre))
                .replace("{{CODIGO}}", escaparHtml(comprobante.codigoCompra()))
                .replace("{{ORIGEN}}", escaparHtml(comprobante.origen()))
                .replace("{{DESTINO}}", escaparHtml(comprobante.destino()))
                .replace("{{SALIDA}}", escaparHtml(formatearFecha(comprobante.fechaSalida())))
                .replace("{{TOTAL}}", formatearPesos(comprobante.total()))
                .replace("{{FILAS}}", filas.toString());
    }

    private void enviar(String correoDestino, String asunto, String cuerpo, boolean html) {
        enviar(correoDestino, asunto, cuerpo, html, null);
    }

    private void enviar(String correoDestino, String asunto, String cuerpo, boolean html, String textoPlano) {
        if (isBlank(correoDestino)) {
            log.warn("[CORREO] No se envía '{}': el destinatario está vacío.", asunto);
            return;
        }
        if (brevoConfigurado()) {
            enviarConBrevo(correoDestino.trim(), asunto, cuerpo, html, textoPlano);
            return;
        }
        if (!smtpConfigurado()) {
            registrarEnConsola(correoDestino, asunto, textoPlano != null ? textoPlano : cuerpo);
            return;
        }

        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            log.error("[CORREO] No hay JavaMailSender disponible para enviar '{}' a {}.",
                    asunto, correoDestino);
            return;
        }

        try {
            if (html) {
                MimeMessage mensaje = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(
                        mensaje, true, StandardCharsets.UTF_8.name());
                configurarRemitente(helper);
                helper.setTo(correoDestino.trim());
                helper.setSubject(asunto);
                if (textoPlano != null) {
                    helper.setText(textoPlano, cuerpo);
                } else {
                    helper.setText(cuerpo, true);
                }
                mailSender.send(mensaje);
            } else {
                SimpleMailMessage mensaje = new SimpleMailMessage();
                configurarRemitente(mensaje);
                mensaje.setTo(correoDestino.trim());
                mensaje.setSubject(asunto);
                mensaje.setText(cuerpo);
                mailSender.send(mensaje);
            }
            log.info("[CORREO ENVIADO] '{}' a {}", asunto, correoDestino);
        } catch (Exception ex) {
            // No se imprime el cuerpo ni el enlace de recuperación: puede contener tokens.
            log.error("[CORREO] Falló el envío de '{}' a {}: {}",
                    asunto, correoDestino, ex.toString());
        }
    }

    private void enviarConBrevo(
            String correoDestino,
            String asunto,
            String cuerpo,
            boolean html,
            String textoPlano
    ) {
        try {
            ObjectNode payload = objectMapper.createObjectNode();
            ObjectNode sender = payload.putObject("sender");
            sender.put("name", fromName);
            sender.put("email", fromEmail);

            ArrayNode destinatarios = payload.putArray("to");
            destinatarios.addObject().put("email", correoDestino);
            if (!isBlank(fromEmail)) {
                payload.putObject("replyTo").put("email", fromEmail);
            }

            payload.put("subject", asunto);
            if (html) {
                payload.put("htmlContent", cuerpo);
                if (textoPlano != null) {
                    payload.put("textContent", textoPlano);
                }
            } else {
                payload.put("textContent", textoPlano != null ? textoPlano : cuerpo);
            }

            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(brevoBaseUrl + "/smtp/email"))
                    .timeout(TIMEOUT_PETICION)
                    .header("api-key", brevoApiKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int status = response.statusCode();
            if (status >= 200 && status < 300) {
                log.info("[CORREO ENVIADO BREVO] '{}' a {}", asunto, correoDestino);
                return;
            }
            log.error("[CORREO BREVO] Falló el envío de '{}' a {}: HTTP {} ({})",
                    asunto, correoDestino, status, resumirErrorBrevo(response.body()));
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.error("[CORREO BREVO] Falló el envío de '{}' a {}: petición interrumpida",
                    asunto, correoDestino);
        } catch (Exception ex) {
            // Nunca se registra api-key, cuerpo ni enlaces con tokens.
            log.error("[CORREO BREVO] Falló el envío de '{}' a {}: {} ({})",
                    asunto, correoDestino, ex.getClass().getSimpleName(),
                    sanitizarMensajeLog(ex.getMessage()));
        }
    }

    private void configurarRemitente(MimeMessageHelper helper) throws Exception {
        String correo = isBlank(fromEmail) ? remitente : fromEmail;
        if (isBlank(correo)) {
            return;
        }
        if (!isBlank(fromName)) {
            helper.setFrom(correo, fromName);
        } else {
            helper.setFrom(correo);
        }
        helper.setReplyTo(correo);
    }

    private void configurarRemitente(SimpleMailMessage mensaje) {
        String correo = isBlank(fromEmail) ? remitente : fromEmail;
        if (isBlank(correo)) {
            return;
        }
        if (!isBlank(fromName)) {
            mensaje.setFrom(fromName + " <" + correo + ">");
        } else {
            mensaje.setFrom(correo);
        }
        mensaje.setReplyTo(correo);
    }

    private boolean brevoConfigurado() {
        return !brevoApiKey.isBlank();
    }

    private String resumirErrorBrevo(String body) {
        if (isBlank(body)) {
            return "sin detalle";
        }
        String resumen;
        try {
            JsonNode nodo = objectMapper.readTree(body);
            String codigo = nodo.path("code").asText("");
            String mensaje = nodo.path("message").asText("");
            if (!codigo.isBlank() && !mensaje.isBlank()) {
                resumen = codigo + ": " + mensaje;
            } else if (!mensaje.isBlank()) {
                resumen = mensaje;
            } else if (!codigo.isBlank()) {
                resumen = codigo;
            } else {
                resumen = "error HTTP de Brevo";
            }
        } catch (Exception ex) {
            resumen = "error HTTP de Brevo";
        }
        return sanitizarMensajeLog(resumen);
    }

    private String sanitizarMensajeLog(String texto) {
        if (isBlank(texto)) {
            return "sin detalle";
        }
        String limpio = texto.replace('\r', ' ').replace('\n', ' ').trim();
        if (!brevoApiKey.isBlank()) {
            limpio = limpio.replace(brevoApiKey, "[REDACTED]");
        }
        limpio = limpio.replaceAll("token=[^&\\s]+", "token=[REDACTED]");
        if (limpio.length() > 120) {
            limpio = limpio.substring(0, 120) + "...";
        }
        return limpio;
    }

    private boolean smtpConfigurado() {
        return !host.isBlank() && !username.isBlank() && !password.isBlank();
    }

    private static void registrarEnConsola(String correoDestino, String asunto, String cuerpo) {
        log.info("[CORREO MODO CONSOLA] Para: {}\nAsunto: {}\n{}", correoDestino, asunto, cuerpo);
    }

    private static String[] separarDetalle(String detalle) {
        String texto = detalle == null ? "" : detalle.trim();
        String silla = "";
        String sinSilla = texto;
        if (texto.startsWith("Silla ")) {
            int separador = texto.indexOf(" - ");
            if (separador > 6) {
                silla = texto.substring(6, separador).trim();
                sinSilla = texto.substring(separador + 3);
            } else {
                silla = texto.substring(6).trim();
                sinSilla = "";
            }
        }

        String pasajero = sinSilla.trim();
        String codigo = "";
        int marcadorCodigo = sinSilla.lastIndexOf(" - Código ");
        if (marcadorCodigo >= 0) {
            pasajero = sinSilla.substring(0, marcadorCodigo).trim();
            codigo = sinSilla.substring(marcadorCodigo + " - Código ".length()).trim();
        }
        return new String[] { silla, pasajero, codigo };
    }

    private static String formatearFecha(String fechaIso) {
        if (isBlank(fechaIso)) {
            return "";
        }
        try {
            OffsetDateTime fecha = OffsetDateTime.parse(fechaIso.trim());
            DateTimeFormatter formato = DateTimeFormatter.ofPattern(
                    "EEEE, d 'de' MMMM 'de' yyyy 'a las' HH:mm",
                    Locale.forLanguageTag("es-CO"));
            String texto = fecha.atZoneSameInstant(ZoneId.of("America/Bogota")).format(formato);
            if (texto.isEmpty()) {
                return texto;
            }
            return String.valueOf(Character.toUpperCase(texto.charAt(0))) + texto.substring(1);
        } catch (DateTimeParseException ex) {
            return fechaIso.trim();
        }
    }

    private static String escaparHtml(String valor) {
        if (valor == null) {
            return "";
        }
        return valor.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }

    private static String valorOComodin(String valor) {
        return isBlank(valor) ? "—" : valor.trim();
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
}
