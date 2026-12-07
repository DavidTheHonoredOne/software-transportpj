package com.transporte.pagos.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.transporte.common.ApiException;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.OffsetDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

/**
 * Adaptador de PayU Latam (Colombia) en SANDBOX. Solo se activa con app.pasarela.proveedor=payu.
 * Versión actual: tarjeta, PSE, consulta de estado y reembolso.
 */
@Component
@Primary
@ConditionalOnProperty(name = "app.pasarela.proveedor", havingValue = "payu")
public class PayuSandboxAdapter implements AdaptadorPasarela {

    private static final Logger log = LoggerFactory.getLogger(PayuSandboxAdapter.class);

    private static final String PAGOS_URL = "https://sandbox.api.payulatam.com/payments-api/4.0/service.cgi";
    private static final String REPORTES_URL = "https://sandbox.api.payulatam.com/reports-api/4.0/service.cgi";
    private static final Duration TIMEOUT_CONEXION = Duration.ofSeconds(10);
    private static final Duration TIMEOUT_PETICION = Duration.ofSeconds(15);

    private final ObjectMapper mapper;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(TIMEOUT_CONEXION)
            .build();
    private final String apiKey;
    private final String apiLogin;
    private final String merchantId;
    private final String accountId;
    private final String urlRespuestaPse;
    private final String bancoPseDefecto;

    public PayuSandboxAdapter(
            ObjectMapper mapper,
            @Value("${app.payu.api-key}") String apiKey,
            @Value("${app.payu.api-login}") String apiLogin,
            @Value("${app.payu.merchant-id}") String merchantId,
            @Value("${app.payu.account-id}") String accountId,
            @Value("${app.payu.pse-url-respuesta:http://localhost:5173/pago/respuesta}") String urlRespuestaPse,
            @Value("${app.payu.pse-banco-defecto:1022}") String bancoPseDefecto
    ) {
        this.mapper = mapper;
        this.apiKey = apiKey;
        this.apiLogin = apiLogin;
        this.merchantId = merchantId;
        this.accountId = accountId;
        this.urlRespuestaPse = urlRespuestaPse;
        this.bancoPseDefecto = bancoPseDefecto;
    }

    @Override
    public ResultadoPasarela cobrar(SolicitudCobroPasarela s) {
        if (s.metodo() == MetodoPago.PSE) {
            return cobrarPse(s);
        }
        return cobrarTarjeta(s);
    }

    private ResultadoPasarela cobrarTarjeta(SolicitudCobroPasarela s) {
        try {
            String ref = "TRANSP-" + s.idCompra() + "-" + System.currentTimeMillis();
            String valor = s.valor().setScale(0, RoundingMode.HALF_UP).toPlainString();
            String digitos = s.numeroTarjeta() == null ? "" : s.numeroTarjeta().replaceAll("\\D", "");
            // En sandbox, PayU decide el resultado según el nombre del titular.
            String nombre = digitos.endsWith("0000") ? "REJECTED" : "APPROVED";

            String correo = s.correo() != null ? s.correo() : "comprador@test.com";
            String vence = formatearVencimiento(s.vencimientoTarjeta());
            String cvv = s.cvv() != null && !s.cvv().isBlank() ? s.cvv().trim() : "123";
            int cuotas = s.cuotas() != null && s.cuotas() > 0 ? s.cuotas() : 1;

            ObjectNode raiz = mapper.createObjectNode();
            raiz.put("language", "es");
            raiz.put("command", "SUBMIT_TRANSACTION");
            raiz.put("test", true);
            raiz.putObject("merchant").put("apiKey", apiKey).put("apiLogin", apiLogin);

            ObjectNode tx = raiz.putObject("transaction");
            ObjectNode order = tx.putObject("order");
            order.put("accountId", accountId);
            order.put("referenceCode", ref);
            order.put("description", "Compra transporte " + s.idCompra());
            order.put("language", "es");
            order.put("signature", md5(apiKey + "~" + merchantId + "~" + ref + "~" + valor + "~COP"));
            order.putObject("additionalValues").putObject("TX_VALUE")
                    .put("value", Long.parseLong(valor)).put("currency", "COP");
            order.putObject("buyer").put("fullName", nombre).put("emailAddress", correo);

            tx.putObject("payer").put("fullName", nombre).put("emailAddress", correo);
            tx.putObject("creditCard").put("number", digitos).put("securityCode", cvv)
                    .put("expirationDate", vence).put("name", nombre);
            tx.putObject("extraParameters").put("INSTALLMENTS_NUMBER", cuotas);
            tx.put("type", "AUTHORIZATION_AND_CAPTURE");
            tx.put("paymentMethod", marcaTarjeta(digitos));
            tx.put("paymentCountry", "CO");

            JsonNode resp = post(PAGOS_URL, raiz);
            String estado = resp.path("transactionResponse").path("state").asText("");
            if (mensajeSiFalla(estado) != null) {
                log.warn("PayU tarjeta no aprobada. ref={} estado={} error={} responseCode={}", ref, estado,
                        resp.path("error").asText(""),
                        resp.path("transactionResponse").path("responseCode").asText(""));
            }
            return new ResultadoPasarela(mapearEstado(estado), ref, mensajeSiFalla(estado));
        } catch (Exception e) {
            log.error("Error al cobrar con tarjeta en PayU", e);
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "No pudimos procesar el pago con la pasarela. Intenta de nuevo.");
        }
    }

    private ResultadoPasarela cobrarPse(SolicitudCobroPasarela s) {
        try {
            String ref = "TRANSP-" + s.idCompra() + "-" + System.currentTimeMillis();
            String valor = s.valor().setScale(0, RoundingMode.HALF_UP).toPlainString();
            String correo = s.correo() != null ? s.correo() : "comprador@test.com";
            String nombre = s.nombreComprador() != null && !s.nombreComprador().isBlank()
                    ? s.nombreComprador() : "Comprador";
            String documento = s.documentoComprador() == null
                    ? "" : s.documentoComprador().replaceAll("\\D", "");
            if (documento.isEmpty()) documento = "1000000000";
            String banco = codigoBanco(s.bancoPse());
            String tipoUsuario = "juridica".equalsIgnoreCase(s.tipoPersonaPse()) ? "J" : "N";

            ObjectNode raiz = mapper.createObjectNode();
            raiz.put("language", "es");
            raiz.put("command", "SUBMIT_TRANSACTION");
            raiz.put("test", true);
            raiz.putObject("merchant").put("apiKey", apiKey).put("apiLogin", apiLogin);

            ObjectNode tx = raiz.putObject("transaction");
            ObjectNode order = tx.putObject("order");
            order.put("accountId", accountId);
            order.put("referenceCode", ref);
            order.put("description", "Compra transporte " + s.idCompra());
            order.put("language", "es");
            order.put("signature", md5(apiKey + "~" + merchantId + "~" + ref + "~" + valor + "~COP"));
            order.putObject("additionalValues").putObject("TX_VALUE")
                    .put("value", Long.parseLong(valor)).put("currency", "COP");
            order.putObject("buyer").put("fullName", nombre).put("emailAddress", correo)
                    .put("contactPhone", "3000000000").put("dniNumber", documento);

            tx.putObject("payer").put("fullName", nombre).put("emailAddress", correo)
                    .put("contactPhone", "3000000000").put("dniNumber", documento);

            ObjectNode extra = tx.putObject("extraParameters");
            extra.put("RESPONSE_URL", urlRespuestaPse);
            extra.put("PSE_REFERENCE1", "127.0.0.1");
            extra.put("FINANCIAL_INSTITUTION_CODE", banco);
            extra.put("USER_TYPE", tipoUsuario);
            extra.put("PSE_REFERENCE2", "CC");
            extra.put("PSE_REFERENCE3", documento);

            tx.put("type", "AUTHORIZATION_AND_CAPTURE");
            tx.put("paymentMethod", "PSE");
            tx.put("paymentCountry", "CO");
            tx.put("ipAddress", "127.0.0.1");
            tx.put("cookie", "cookie_" + ref);
            tx.put("userAgent", "Mozilla/5.0");

            JsonNode resp = post(PAGOS_URL, raiz);
            JsonNode tr = resp.path("transactionResponse");
            String estado = tr.path("state").asText("");
            String bankUrl = tr.path("extraParameters").path("BANK_URL").asText(null);

            String mensaje = mensajeSiFalla(estado);
            if (mensaje != null) {
                log.warn("PayU PSE no aprobado. ref={} estado={} error={} responseCode={}", ref, estado,
                        resp.path("error").asText(""), tr.path("responseCode").asText(""));
            }
            return new ResultadoPasarela(mapearEstado(estado), ref, mensaje, bankUrl);
        } catch (Exception e) {
            log.error("Error al cobrar con PSE en PayU", e);
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "No pudimos iniciar el pago PSE. Intenta de nuevo.");
        }
    }

    @Override
    public ResultadoPasarela consultarEstado(String refPasarela, OffsetDateTime creadoEn) {
        try {
            JsonNode resp = post(REPORTES_URL, detallePorReferencia(refPasarela));
            String estado = resp.path("result").path("payload").path(0)
                    .path("transactions").path(0).path("transactionResponse").path("state").asText("PENDING");
            return new ResultadoPasarela(mapearEstado(estado), refPasarela, mensajeSiFalla(estado));
        } catch (Exception e) {
            log.error("Error al consultar el estado en PayU. ref={}", refPasarela, e);
            return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                    "No se pudo consultar el estado del pago.");
        }
    }

    /**
     * Solo devuelve un resultado cuando PayU APRUEBA el reembolso. En cualquier otro caso lanza
     * REEMBOLSO_NO_DISPONIBLE para que la cancelación no se confirme sin que PayU haya devuelto el dinero.
     */
    @Override
    public ResultadoPasarela reembolsar(String refPasarelaOriginal, BigDecimal valor) {
        if (refPasarelaOriginal == null || refPasarelaOriginal.isBlank()) {
            log.warn("Reembolso sin referencia del pago original.");
            throw reembolsoNoDisponible();
        }
        if (valor == null || valor.signum() <= 0) {
            log.warn("Reembolso con valor no válido. ref={}", refPasarelaOriginal);
            throw reembolsoNoDisponible();
        }
        try {
            // 1) Buscar la orden y la transacción originales a partir del referenceCode.
            JsonNode detalle = post(REPORTES_URL, detallePorReferencia(refPasarelaOriginal));
            JsonNode orden = detalle.path("result").path("payload").path(0);
            String orderId = orden.path("id").asText("");
            String txId = orden.path("transactions").path(0).path("id").asText("");
            if (orderId.isBlank() || txId.isBlank()) {
                log.warn("No se encontró la transacción original en PayU. ref={}", refPasarelaOriginal);
                throw reembolsoNoDisponible();
            }

            // 2) Enviar el reembolso.
            long monto = valor.setScale(0, RoundingMode.HALF_UP).longValue();
            ObjectNode raiz = mapper.createObjectNode();
            raiz.put("language", "es");
            raiz.put("command", "SUBMIT_TRANSACTION");
            raiz.put("test", true);
            raiz.putObject("merchant").put("apiKey", apiKey).put("apiLogin", apiLogin);

            ObjectNode tx = raiz.putObject("transaction");
            tx.putObject("order").put("id", orderId);
            tx.put("type", "REFUND");
            tx.put("reason", "Cancelación de tiquete");
            tx.put("parentTransactionId", txId);
            // Reembolso parcial (90 % / 50 %). SIN VERIFICAR contra PayU: probar en sandbox.
            tx.putObject("additionalValues").putObject("TX_VALUE")
                    .put("value", monto).put("currency", "COP");

            JsonNode resp = post(PAGOS_URL, raiz);
            JsonNode tr = resp.path("transactionResponse");
            String estado = tr.path("state").asText("");

            if (mapearEstado(estado) != EstadoPago.APROBADO) {
                log.warn("PayU no aprobó el reembolso. ref={} estado={} error={} responseCode={}",
                        refPasarelaOriginal, estado, resp.path("error").asText(""),
                        tr.path("responseCode").asText(""));
                throw reembolsoNoDisponible();
            }
            return new ResultadoPasarela(EstadoPago.APROBADO, refPasarelaOriginal, null);
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            log.error("Error al reembolsar en PayU. ref={}", refPasarelaOriginal, e);
            throw reembolsoNoDisponible();
        }
    }

    private static ApiException reembolsoNoDisponible() {
        return ApiException.conflict("REEMBOLSO_NO_DISPONIBLE",
                "No pudimos procesar el reembolso con la pasarela. Intenta de nuevo más tarde.");
    }

    private ObjectNode detallePorReferencia(String referencia) {
        ObjectNode raiz = mapper.createObjectNode();
        raiz.put("language", "es");
        raiz.put("command", "ORDER_DETAIL_BY_REFERENCE_CODE");
        raiz.put("test", true);
        raiz.putObject("merchant").put("apiKey", apiKey).put("apiLogin", apiLogin);
        raiz.putObject("details").put("referenceCode", referencia);
        return raiz;
    }

    private JsonNode post(String url, ObjectNode cuerpo) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .timeout(TIMEOUT_PETICION)
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(cuerpo)))
                .build();
        HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (r.statusCode() < 200 || r.statusCode() >= 300) {
            throw new IllegalStateException("PayU respondió con HTTP " + r.statusCode());
        }
        return mapper.readTree(r.body());
    }

    /** Si el frontend manda el código numérico del banco se usa tal cual; si no, el de la propiedad. */
    private String codigoBanco(String banco) {
        if (banco != null && banco.trim().matches("\\d+")) return banco.trim();
        return bancoPseDefecto;
    }

    private static String marcaTarjeta(String digitos) {
        if (digitos.startsWith("4")) return "VISA";
        if (digitos.startsWith("5") || digitos.startsWith("2")) return "MASTERCARD";
        if (digitos.startsWith("34") || digitos.startsWith("37")) return "AMEX";
        return "VISA";
    }

    /** Convierte "MM/AA" o "MM/AAAA" al formato de PayU "AAAA/MM". */
    private static String formatearVencimiento(String vence) {
        if (vence == null || !vence.contains("/")) return "2032/12";
        String[] p = vence.trim().split("/");
        if (p.length < 2) return "2032/12";
        String mes = p[0].trim().length() == 1 ? "0" + p[0].trim() : p[0].trim();
        String anio = p[1].trim().length() == 2 ? "20" + p[1].trim() : p[1].trim();
        return anio + "/" + mes;
    }

    private static EstadoPago mapearEstado(String estadoPayu) {
        return switch (estadoPayu) {
            case "APPROVED" -> EstadoPago.APROBADO;
            case "PENDING", "SUBMITTED" -> EstadoPago.PENDIENTE;
            default -> EstadoPago.RECHAZADO;
        };
    }

    private static String mensajeSiFalla(String estadoPayu) {
        return switch (estadoPayu) {
            case "APPROVED", "PENDING", "SUBMITTED" -> null;
            case "" -> "PayU no devolvió un estado válido.";
            default -> "Pago no aprobado por PayU (" + estadoPayu + ").";
        };
    }

    private static String md5(String texto) throws Exception {
        byte[] h = MessageDigest.getInstance("MD5").digest(texto.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : h) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}