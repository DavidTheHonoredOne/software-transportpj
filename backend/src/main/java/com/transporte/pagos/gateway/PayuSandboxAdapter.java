package com.transporte.pagos.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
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
import java.time.OffsetDateTime;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

/**
 * Adaptador de PayU Latam (Colombia) en SANDBOX. Solo se activa con app.pasarela.proveedor=payu.
 * Versión actual: tarjeta, PSE y consulta de estado. El reembolso queda pendiente.
 */
@Component
@Primary
@ConditionalOnProperty(name = "app.pasarela.proveedor", havingValue = "payu")
public class PayuSandboxAdapter implements AdaptadorPasarela {

    private static final String PAGOS_URL = "https://sandbox.api.payulatam.com/payments-api/4.0/service.cgi";
    private static final String REPORTES_URL = "https://sandbox.api.payulatam.com/reports-api/4.0/service.cgi";

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();
    private final String apiKey;
    private final String apiLogin;
    private final String merchantId;
    private final String accountId;
    private final String urlRespuestaPse;
    private final String bancoPseDefecto;

    public PayuSandboxAdapter(
            @Value("${app.payu.api-key}") String apiKey,
            @Value("${app.payu.api-login}") String apiLogin,
            @Value("${app.payu.merchant-id}") String merchantId,
            @Value("${app.payu.account-id}") String accountId,
            @Value("${app.payu.pse-url-respuesta:http://localhost:5173/pago/respuesta}") String urlRespuestaPse,
            @Value("${app.payu.pse-banco-defecto:1022}") String bancoPseDefecto
    ) {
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
            return new ResultadoPasarela(mapearEstado(estado), ref, mensajeSiFalla(estado));
        } catch (Exception e) {
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null, "Error con PayU: " + e.getMessage());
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
                String detalle = resp.path("error").asText("");
                if (detalle.isBlank()) detalle = tr.path("responseCode").asText("");
                if (!detalle.isBlank()) mensaje = mensaje + " " + detalle;
            }
            return new ResultadoPasarela(mapearEstado(estado), ref, mensaje, bankUrl);
        } catch (Exception e) {
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null, "Error con PayU PSE: " + e.getMessage());
        }
    }

    @Override
    public ResultadoPasarela consultarEstado(String refPasarela, OffsetDateTime creadoEn) {
        try {
            ObjectNode raiz = mapper.createObjectNode();
            raiz.put("language", "es");
            raiz.put("command", "ORDER_DETAIL_BY_REFERENCE_CODE");
            raiz.put("test", true);
            raiz.putObject("merchant").put("apiKey", apiKey).put("apiLogin", apiLogin);
            raiz.putObject("details").put("referenceCode", refPasarela);

            JsonNode resp = post(REPORTES_URL, raiz);
            String estado = resp.path("result").path("payload").path(0)
                    .path("transactions").path(0).path("transactionResponse").path("state").asText("PENDING");
            return new ResultadoPasarela(mapearEstado(estado), refPasarela, mensajeSiFalla(estado));
        } catch (Exception e) {
            return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela, "No se pudo consultar: " + e.getMessage());
        }
    }

    @Override
    public ResultadoPasarela reembolsar(String refPasarelaOriginal, BigDecimal valor) {
        return new ResultadoPasarela(EstadoPago.RECHAZADO, refPasarelaOriginal,
                "Reembolso con PayU aún no está implementado.");
    }

    private JsonNode post(String url, ObjectNode cuerpo) throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(cuerpo)))
                .build();
        HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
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
            case "PENDING" -> EstadoPago.PENDIENTE;
            default -> EstadoPago.RECHAZADO;
        };
    }

    private static String mensajeSiFalla(String estadoPayu) {
        return switch (estadoPayu) {
            case "APPROVED", "PENDING" -> null;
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