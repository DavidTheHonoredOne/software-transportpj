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
        String asunto = "Restablece tu contraseña de Kamino";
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

    private static String construirRecuperacionHtml(String nombre, String enlace) {
        String plantilla = """
                <!DOCTYPE html>
                <html lang="es">
                <head>
                  <meta charset="UTF-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1.0">
                  <title>Recupera tu contraseña de Kamino</title>
                  <style>
                    @media only screen and (max-width: 620px) {
                      .kamino-card { width: 100% !important; }
                      .kamino-pad { padding: 20px !important; }
                    }
                  </style>
                </head>
                <body style="margin:0; padding:0; background-color:#F8FAFC;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                         style="background-color:#F8FAFC;">
                    <tr>
                      <td align="center" style="padding:24px 12px;">
                        <table role="presentation" class="kamino-card" width="600" cellpadding="0" cellspacing="0"
                               border="0" style="width:100%; max-width:600px; background-color:#FFFFFF;
                               border-radius:14px; overflow:hidden; box-shadow:0 6px 18px rgba(14,23,42,0.08);
                               font-family:Arial,Helvetica,sans-serif; color:#0E172A;">
                          <tr>
                            <td style="background-color:#0E172A; padding:24px 28px;">
                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                  <td style="font-size:24px; font-weight:bold; color:#FFFFFF;
                                             letter-spacing:0.5px;">Kamino</td>
                                  <td align="right">
                                    <span style="display:inline-block; background-color:#1E3A8A; color:#DBEAFE;
                                                 padding:6px 10px; border-radius:999px; font-size:11px;
                                                 font-weight:bold; letter-spacing:0.5px;">SEGURIDAD</span>
                                  </td>
                                </tr>
                              </table>
                              <h1 style="margin:18px 0 0; font-size:22px; line-height:30px; color:#FFFFFF;">
                                Recupera tu contraseña de Kamino
                              </h1>
                            </td>
                          </tr>
                          <tr>
                            <td class="kamino-pad" style="padding:28px;">
                              <p style="margin:0 0 12px; font-size:15px; line-height:23px;">
                                Hola <strong>{{NOMBRE}}</strong>,
                              </p>
                              <p style="margin:0 0 22px; font-size:14px; line-height:22px; color:#334155;">
                                Recibimos una solicitud para restablecer la contraseña de tu cuenta en Kamino.
                              </p>

                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                  <td align="center" style="padding:0 0 22px;">
                                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                                      <tr>
                                        <td align="center" bgcolor="#2563EB" style="border-radius:10px;">
                                          <a href="{{ENLACE}}" target="_blank"
                                             style="display:inline-block; padding:13px 26px; font-size:14px;
                                                    font-weight:bold; color:#FFFFFF; text-decoration:none;">
                                            Restablecer mi contraseña
                                          </a>
                                        </td>
                                      </tr>
                                    </table>
                                  </td>
                                </tr>
                              </table>

                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                                     style="background-color:#EFF6FF; border:1px solid #BFDBFE;
                                     border-radius:10px;">
                                <tr>
                                  <td style="padding:14px 16px; font-size:13px; line-height:20px; color:#1E3A8A;">
                                    <strong>El enlace vence en 30 minutos.</strong><br>
                                    Si el botón no funciona, copia y pega este enlace:<br>
                                    <span style="color:#2563EB; word-break:break-all;">{{ENLACE}}</span>
                                  </td>
                                </tr>
                              </table>

                              <p style="margin:18px 0 0; font-size:13px; line-height:20px; color:#475569;">
                                Si no solicitaste este cambio, ignora este mensaje. Tu contraseña no cambiará.
                              </p>
                              <p style="margin:24px 0 0; font-size:14px; line-height:22px; color:#0E172A;">
                                Equipo Kamino
                              </p>
                            </td>
                          </tr>
                          <tr>
                            <td style="background-color:#0E172A; padding:18px 28px; text-align:center;
                                       font-size:12px; line-height:18px; color:#CBD5E1;">
                              © 2026 Kamino · Proyecto académico · Universidad de Pamplona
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
                .replace("{{NOMBRE}}", escaparHtml(nombre))
                .replace("{{ENLACE}}", escaparHtml(enlace));
    }

    public void enviarComprobanteCompra(ComprobanteCompra comprobante) {
        String nombre = isBlank(comprobante.nombreComprador())
                ? "cliente"
                : comprobante.nombreComprador().trim();
        String cuerpo = construirComprobanteHtml(comprobante, nombre);
        enviar(comprobante.correoDestino(), "Comprobante de compra Kamino", cuerpo, true);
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
                    .append("<td style=\"padding:12px; border-bottom:1px solid #E2E8F0; font-size:13px; ")
                    .append("color:#0E172A; text-align:center;\">")
                    .append(escaparHtml(silla)).append("</td>")
                    .append("<td style=\"padding:12px; border-bottom:1px solid #E2E8F0; font-size:13px; ")
                    .append("color:#0E172A;\">")
                    .append(escaparHtml(pasajero)).append("</td>")
                    .append("<td style=\"padding:12px; border-bottom:1px solid #E2E8F0; font-size:12px; ")
                    .append("color:#2563EB; word-break:break-all;\">")
                    .append(escaparHtml(codigo)).append("</td></tr>");
            indice++;
        }
        if (filas.isEmpty()) {
            filas.append("<tr><td colspan=\"3\" style=\"padding:14px; text-align:center; ")
                    .append("font-size:13px; color:#64748B;\">Sin tiquetes asociados.</td></tr>");
        }

        String plantilla = """
                <!DOCTYPE html>
                <html lang="es">
                <head>
                  <meta charset="UTF-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1.0">
                  <title>Comprobante de compra Kamino</title>
                  <style>
                    @media only screen and (max-width: 620px) {
                      .kamino-card { width: 100% !important; }
                      .kamino-pad { padding: 20px !important; }
                    }
                  </style>
                </head>
                <body style="margin:0; padding:0; background-color:#F8FAFC;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                         style="background-color:#F8FAFC;">
                    <tr>
                      <td align="center" style="padding:24px 12px;">
                        <table role="presentation" class="kamino-card" width="600" cellpadding="0" cellspacing="0"
                               border="0" style="width:100%; max-width:600px; background-color:#FFFFFF;
                               border-radius:14px; overflow:hidden; box-shadow:0 6px 18px rgba(14,23,42,0.08);
                               font-family:Arial,Helvetica,sans-serif; color:#0E172A;">
                          <tr>
                            <td style="background-color:#0E172A; padding:24px 28px;">
                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                  <td style="font-size:24px; font-weight:bold; color:#FFFFFF;
                                             letter-spacing:0.5px;">Kamino</td>
                                  <td align="right">
                                    <span style="display:inline-block; background-color:#1E3A8A; color:#DBEAFE;
                                                 padding:6px 10px; border-radius:999px; font-size:11px;
                                                 font-weight:bold; letter-spacing:0.5px;">COMPROBANTE</span>
                                  </td>
                                </tr>
                              </table>
                              <h1 style="margin:18px 0 0; font-size:22px; line-height:30px; color:#FFFFFF;">
                                Comprobante de compra Kamino
                              </h1>
                            </td>
                          </tr>
                          <tr>
                            <td class="kamino-pad" style="padding:28px;">
                              <p style="margin:0 0 12px; font-size:15px; line-height:23px;">
                                Hola <strong>{{NOMBRE}}</strong>,
                              </p>
                              <p style="margin:0 0 22px; font-size:14px; line-height:22px; color:#334155;">
                                Tu compra en Kamino fue confirmada. Este es tu comprobante:
                              </p>

                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                                     style="background-color:#F8FAFC; border:1px solid #E2E8F0;
                                     border-radius:12px; padding:18px;">
                                <tr>
                                  <td style="padding:18px 18px 0;">
                                    <span style="display:inline-block; background-color:#DBEAFE; color:#2563EB;
                                                 padding:6px 10px; border-radius:999px; font-size:11px;
                                                 font-weight:bold; letter-spacing:0.5px;">CÓDIGO DE COMPRA</span>
                                    <div style="margin-top:10px; font-size:20px; line-height:26px;
                                                font-weight:bold; color:#0E172A;">{{CODIGO}}</div>
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:16px 18px 0; font-size:14px; line-height:23px; color:#334155;">
                                    <strong style="color:#0E172A;">Ruta:</strong> {{ORIGEN}} &rarr; {{DESTINO}}<br>
                                    <strong style="color:#0E172A;">Salida:</strong> {{SALIDA}}
                                  </td>
                                </tr>
                                <tr>
                                  <td style="padding:18px;">
                                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                                           border="0" style="background-color:#FFF7ED; border:1px solid #FED7AA;
                                           border-radius:10px;">
                                      <tr>
                                        <td style="padding:14px 16px; font-size:13px; font-weight:bold;
                                                   color:#9A3412;">Total pagado</td>
                                        <td align="right" style="padding:14px 16px; font-size:22px;
                                                                 font-weight:bold; color:#F97316;">
                                          COP {{TOTAL}}
                                        </td>
                                      </tr>
                                    </table>
                                  </td>
                                </tr>
                              </table>

                              <p style="margin:24px 0 10px; font-size:14px; font-weight:bold; color:#2563EB;">
                                Pasajeros y tiquetes
                              </p>
                              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                                     style="border-collapse:collapse; border:1px solid #E2E8F0;
                                     border-radius:10px; overflow:hidden;">
                                <tr style="background-color:#0E172A;">
                                  <th align="center" style="padding:11px 12px; font-size:11px; color:#FFFFFF;
                                                            letter-spacing:0.5px;">SILLA</th>
                                  <th align="left" style="padding:11px 12px; font-size:11px; color:#FFFFFF;
                                                          letter-spacing:0.5px;">PASAJERO</th>
                                  <th align="left" style="padding:11px 12px; font-size:11px; color:#FFFFFF;
                                                          letter-spacing:0.5px;">CÓDIGO DE TIQUETE</th>
                                </tr>
                                {{FILAS}}
                              </table>

                              <p style="margin:16px 0 0; font-size:13px; line-height:20px; color:#475569;">
                                Presenta el código de tu tiquete al abordar.
                              </p>
                              <p style="margin:24px 0 0; font-size:14px; line-height:22px; color:#0E172A;">
                                Buen viaje,<br><strong>Equipo Kamino</strong>
                              </p>
                            </td>
                          </tr>
                          <tr>
                            <td style="background-color:#0E172A; padding:18px 28px; text-align:center;
                                       font-size:12px; line-height:18px; color:#CBD5E1;">
                              © 2026 Kamino · Proyecto académico · Universidad de Pamplona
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
                if (!remitente.isBlank()) {
                    helper.setFrom(remitente);
                }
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
                if (!remitente.isBlank()) {
                    mensaje.setFrom(remitente);
                }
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
