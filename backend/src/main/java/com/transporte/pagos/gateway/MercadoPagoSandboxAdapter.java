package com.transporte.pagos.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

/**
 * Adaptador de Mercado Pago Colombia (Sandbox).
 * Solo se activa con {@code app.pasarela.proveedor=mercadopago}.
 * Tarjeta y reembolsos usan Orders API v1 ({@code /v1/orders}, {@code /v1/orders/{id}/refund});
 * PSE usa Checkout Pro ({@code /checkout/preferences}) con verificación vía {@code /v1/payments/search}.
 */
@Component
@Primary
@ConditionalOnProperty(name = "app.pasarela.proveedor", havingValue = "mercadopago")
public class MercadoPagoSandboxAdapter implements AdaptadorPasarela {

    private static final Logger log = LoggerFactory.getLogger(MercadoPagoSandboxAdapter.class);

    private static final String BASE_URL_DEFECTO = "https://api.mercadopago.com";
    private static final String URL_RESPUESTA_PSE_DEFECTO = "http://localhost:5173/pago/respuesta";
    private static final String BANCO_PSE_DEFECTO = "1007";
    private static final Duration TIMEOUT_CONEXION = Duration.ofSeconds(5);
    private static final Duration TIMEOUT_PETICION = Duration.ofSeconds(8);
    private static final DateTimeFormatter FORMATO_EXPIRACION_MP =
            DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSSXXX");
    private static final int MAX_REFERENCIA = 100;
    private static final String MENSAJE_RECHAZO_GENERICO =
            "No pudimos procesar tu pago. Verifica los datos ingresados o intenta con otro medio de pago.";
    private static final Set<String> TITULARES_SANDBOX = Set.of("APRO", "OTHE", "FUND", "CONT");

    private static final Map<String, String> BANCOS_PSE_COLOMBIA = Map.of(
            "bancolombia", "1007",
            "banco de bogota", "1001",
            "davivienda", "1051",
            "bbva colombia", "1013",
            "bbva", "1013",
            "banco de occidente", "1023",
            "banco popular", "1002",
            "banco caja social", "1032",
            "nequi", "1507"
    );

    private final ObjectMapper mapper;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(TIMEOUT_CONEXION)
            .build();
    private final String baseUrl;
    private final String publicKey;
    private final String accessToken;
    private final String urlRespuestaPse;
    private final String bancoPseDefecto;
    private final String sandboxPayerEmail;

    public MercadoPagoSandboxAdapter(
            ObjectMapper mapper,
            @Value("${app.mercadopago.base-url:" + BASE_URL_DEFECTO + "}") String baseUrl,
            @Value("${app.mercadopago.public-key:}") String publicKey,
            @Value("${app.mercadopago.access-token:}") String accessToken,
            @Value("${app.mercadopago.pse-url-respuesta:http://localhost:5173/pago/respuesta}") String urlRespuestaPse,
            @Value("${app.mercadopago.pse-banco-defecto:" + BANCO_PSE_DEFECTO + "}") String bancoPseDefecto,
            @Value("${app.mercadopago.sandbox-payer-email:}") String sandboxPayerEmail
    ) {
        this.mapper = mapper;
        this.baseUrl = isBlank(baseUrl) ? BASE_URL_DEFECTO : baseUrl.trim().replaceAll("/+$", "");
        this.publicKey = publicKey == null ? "" : publicKey.trim();
        this.accessToken = accessToken == null ? "" : accessToken.trim();
        this.urlRespuestaPse = normalizarUrlRespuestaPse(urlRespuestaPse);
        this.bancoPseDefecto = isBlank(bancoPseDefecto) ? BANCO_PSE_DEFECTO : bancoPseDefecto.trim();
        this.sandboxPayerEmail = sandboxPayerEmail == null ? "" : sandboxPayerEmail.trim();
    }

    @Override
    public ResultadoPasarela cobrar(SolicitudCobroPasarela solicitud) {
        if (solicitud.metodo() == MetodoPago.PSE) {
            return cobrarPse(solicitud);
        }
        return cobrarTarjeta(solicitud);
    }

    private ResultadoPasarela cobrarTarjeta(SolicitudCobroPasarela s) {
        if (isBlank(publicKey) || isBlank(accessToken)) {
            log.warn("Mercado Pago tarjeta sin credenciales configuradas. idCompra={}", s.idCompra());
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "La pasarela de pagos no está configurada correctamente.");
        }

        Vencimiento vencimiento = parsearVencimiento(s.vencimientoTarjeta());
        if (vencimiento == null) {
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "La fecha de vencimiento de la tarjeta no es válida.");
        }

        try {
            String digitos = soloDigitos(s.numeroTarjeta());
            String cvv = !isBlank(s.cvv()) ? s.cvv().trim() : "123";
            String titular = resolverTitularSandbox(digitos, s.nombreTitular());
            String documento = resolverDocumento(s.documentoComprador());

            // Paso 1: Tokenizar tarjeta en Mercado Pago
            ObjectNode bodyToken = mapper.createObjectNode();
            bodyToken.put("card_number", digitos);
            bodyToken.put("expiration_month", vencimiento.mes());
            bodyToken.put("expiration_year", vencimiento.anio());
            bodyToken.put("security_code", cvv);
            ObjectNode cardholder = bodyToken.putObject("cardholder");
            cardholder.put("name", titular);
            cardholder.putObject("identification")
                    .put("type", "CC")
                    .put("number", documento);

            String urlToken = baseUrl + "/v1/card_tokens?public_key="
                    + URLEncoder.encode(publicKey, StandardCharsets.UTF_8);
            RespuestaHttp respToken = enviarJson("POST", urlToken, bodyToken, false, null);
            if (!esExitoHttp(respToken.statusCode())) {
                registrarErrorMp("tokenización de tarjeta", respToken.statusCode(), respToken.body(), s.idCompra());
                return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                        "No pudimos validar los datos de la tarjeta en la pasarela.");
            }

            JsonNode tokenJson = mapper.readTree(respToken.body());
            String token = normalizarTexto(tokenJson.path("id").asText(null));
            if (token == null) {
                log.warn("Mercado Pago devolvió token de tarjeta vacío. idCompra={}", s.idCompra());
                return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                        "No pudimos validar los datos de la tarjeta en la pasarela.");
            }

            // Paso 2: Crear orden de pago con Orders API v1 (/v1/orders)
            String monto = formatearMontoCop(s.valor());
            int cuotas = s.cuotas() != null && s.cuotas() > 0 ? s.cuotas() : 1;
            String externalRef = "TRANSP-" + s.idCompra() + "-" + System.currentTimeMillis();
            String idempotencyKey = "kamino-card-" + s.idCompra() + "-" + UUID.randomUUID();

            ObjectNode bodyOrden = mapper.createObjectNode();
            bodyOrden.put("type", "online");
            bodyOrden.put("processing_mode", "automatic");
            bodyOrden.put("total_amount", monto);
            bodyOrden.put("description", "Compra Kamino #" + s.idCompra());
            bodyOrden.put("external_reference", externalRef);

            ObjectNode payer = bodyOrden.putObject("payer");
            payer.put("email", resolverCorreoPagador(s.correo()));
            payer.putObject("identification")
                    .put("type", "CC")
                    .put("number", documento);

            ArrayNode payments = bodyOrden.putObject("transactions").putArray("payments");
            ObjectNode payment = payments.addObject();
            payment.put("amount", monto);
            payment.putObject("payment_method")
                    .put("id", marcaTarjeta(digitos))
                    .put("type", "credit_card")
                    .put("token", token)
                    .put("installments", cuotas);

            RespuestaHttp respOrden = enviarJson(
                    "POST", baseUrl + "/v1/orders", bodyOrden, true, idempotencyKey);

            if (respOrden.statusCode() == 402) {
                return procesarRechazo402("cobro con tarjeta", respOrden.body(), s.idCompra());
            }
            if (!esExitoHttp(respOrden.statusCode())) {
                registrarErrorMp("cobro con tarjeta", respOrden.statusCode(), respOrden.body(), s.idCompra());
                return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                        "No pudimos procesar el pago con tarjeta en la pasarela.");
            }

            JsonNode ordenJson = mapper.readTree(respOrden.body());
            String orderId = normalizarReferencia(ordenJson.path("id").asText(null));
            JsonNode paymentNode = primerPago(ordenJson);
            String status = resolverEstadoCrudo(ordenJson, paymentNode);
            String statusDetail = resolverDetalleCrudo(ordenJson, paymentNode);
            EstadoPago estado = mapearEstado(status);
            String mensaje = estado == EstadoPago.RECHAZADO ? MENSAJE_RECHAZO_GENERICO : null;

            if (estado == EstadoPago.RECHAZADO) {
                log.warn("Mercado Pago tarjeta no aprobada. idCompra={} ref={} status={} statusDetail={}",
                        s.idCompra(), orderId, status, statusDetail);
            }
            return new ResultadoPasarela(estado, orderId, mensaje);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Cobro con tarjeta en Mercado Pago interrumpido. idCompra={}", s.idCompra());
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "No pudimos procesar el pago con la pasarela. Intenta de nuevo.");
        } catch (Exception e) {
            log.error("Error al cobrar con tarjeta en Mercado Pago. idCompra={} causa={}",
                    s.idCompra(), e.getClass().getSimpleName());
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "No pudimos procesar el pago con la pasarela. Intenta de nuevo.");
        }
    }

    private ResultadoPasarela cobrarPse(SolicitudCobroPasarela s) {
        if (isBlank(accessToken)) {
            log.warn("Mercado Pago PSE sin access token configurado. idCompra={}", s.idCompra());
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "La pasarela de pagos no está configurada correctamente.");
        }

        try {
            long monto = s.valor().setScale(0, RoundingMode.HALF_UP).longValue();
            String externalRef = "TRANSP-" + s.idCompra() + "-" + System.currentTimeMillis();
            String idempotencyKey = "kamino-pse-" + s.idCompra() + "-" + UUID.randomUUID();

            ObjectNode body = mapper.createObjectNode();
            ArrayNode items = body.putArray("items");
            items.addObject()
                    .put("title", "Compra Kamino #" + s.idCompra())
                    .put("quantity", 1)
                    .put("currency_id", "COP")
                    .put("unit_price", monto);

            ObjectNode paymentMethods = body.putObject("payment_methods");
            ArrayNode excluidos = paymentMethods.putArray("excluded_payment_types");
            excluidos.addObject().put("id", "credit_card");
            excluidos.addObject().put("id", "debit_card");
            excluidos.addObject().put("id", "ticket");
            excluidos.addObject().put("id", "prepaid_card");
            excluidos.addObject().put("id", "atm");
            ArrayNode metodosExcluidos = paymentMethods.putArray("excluded_payment_methods");
            metodosExcluidos.addObject().put("id", "boton_bancolombia");
            paymentMethods.put("default_payment_method_id", "pse");

            body.put("external_reference", externalRef);
            body.put("statement_descriptor", "KAMINO");
            body.putObject("back_urls")
                    .put("success", urlRespuestaPse)
                    .put("failure", urlRespuestaPse)
                    .put("pending", urlRespuestaPse);
            if (admiteAutoReturnMercadoPago(urlRespuestaPse)) {
                body.put("auto_return", "approved");
            }
            if (s.expiraEn() != null) {
                body.put("expires", true);
                body.put("expiration_date_to", formatearFechaExpiracionMp(s.expiraEn()));
            }

            RespuestaHttp resp = enviarJson(
                    "POST", baseUrl + "/checkout/preferences", body, true, idempotencyKey);
            if (!esExitoHttp(resp.statusCode())) {
                registrarErrorMp("cobro PSE Checkout Pro", resp.statusCode(), resp.body(), s.idCompra());
                return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                        "No pudimos iniciar el pago PSE. Intenta de nuevo.");
            }

            JsonNode prefJson = mapper.readTree(resp.body());
            String sandboxInitPoint = normalizarTexto(prefJson.path("sandbox_init_point").asText(null));
            String initPoint = normalizarTexto(prefJson.path("init_point").asText(null));
            String redirectUrl = sandboxInitPoint != null ? sandboxInitPoint : initPoint;

            if (redirectUrl == null) {
                log.warn("Mercado Pago Checkout Pro PSE sin URL de redirección. idCompra={} ref={}",
                        s.idCompra(), externalRef);
                return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                        "No fue posible obtener el enlace del banco para PSE. Intenta de nuevo.");
            }

            return new ResultadoPasarela(EstadoPago.PENDIENTE, externalRef, null, redirectUrl);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Cobro PSE en Mercado Pago interrumpido. idCompra={}", s.idCompra());
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "No pudimos iniciar el pago PSE. Intenta de nuevo.");
        } catch (Exception e) {
            log.error("Error al cobrar con PSE en Mercado Pago. idCompra={} causa={}",
                    s.idCompra(), e.getClass().getSimpleName());
            return new ResultadoPasarela(EstadoPago.RECHAZADO, null,
                    "No pudimos iniciar el pago PSE. Intenta de nuevo.");
        }
    }

    @Override
    public ResultadoPasarela consultarEstado(String refPasarela, OffsetDateTime creadoEn) {
        if (isBlank(refPasarela)) {
            log.warn("Consulta de estado en Mercado Pago sin referencia.");
            return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                    "No se pudo consultar el estado del pago.", null, false);
        }
        if (isBlank(accessToken)) {
            log.warn("Consulta de estado en Mercado Pago sin credenciales.");
            return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                    "No se pudo consultar el estado del pago.", null, true);
        }
        String refLimpia = refPasarela.trim();
        if (refLimpia.startsWith("TRANSP-")) {
            return consultarEstadoPorExternalReference(refPasarela, refLimpia);
        }
        return consultarEstadoOrden(refPasarela, refLimpia);
    }

    private ResultadoPasarela consultarEstadoOrden(String refPasarela, String refLimpia) {
        try {
            String url = baseUrl + "/v1/orders/" + URLEncoder.encode(refLimpia, StandardCharsets.UTF_8);
            RespuestaHttp resp = enviarJson("GET", url, null, true, null);
            if (!esExitoHttp(resp.statusCode())) {
                registrarErrorMp("consulta de estado", resp.statusCode(), resp.body(), refLimpia);
                return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                        "No se pudo consultar el estado del pago.", null, true);
            }

            JsonNode ordenJson = mapper.readTree(resp.body());
            JsonNode paymentNode = primerPago(ordenJson);
            String status = resolverEstadoCrudo(ordenJson, paymentNode);
            String statusDetail = resolverDetalleCrudo(ordenJson, paymentNode);
            EstadoPago estado = mapearEstado(status);
            String mensaje = estado == EstadoPago.RECHAZADO ? MENSAJE_RECHAZO_GENERICO : null;
            if (estado == EstadoPago.RECHAZADO) {
                log.warn("Mercado Pago orden no aprobada. ref={} status={} statusDetail={}",
                        refPasarela, status, statusDetail);
            }
            boolean enProceso = estado == EstadoPago.PENDIENTE;
            return new ResultadoPasarela(estado, refPasarela, mensaje, null, enProceso);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Consulta de estado en Mercado Pago interrumpida. ref={}", refPasarela);
            return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                    "No se pudo consultar el estado del pago.", null, true);
        } catch (Exception e) {
            log.warn("Error al consultar estado en Mercado Pago. ref={} causa={}",
                    refPasarela, e.getClass().getSimpleName());
            return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                    "No se pudo consultar el estado del pago.", null, true);
        }
    }

    private ResultadoPasarela consultarEstadoPorExternalReference(String refPasarela, String refLimpia) {
        try {
            String url = baseUrl + "/v1/payments/search?external_reference="
                    + URLEncoder.encode(refLimpia, StandardCharsets.UTF_8)
                    + "&sort=date_created&criteria=desc";
            RespuestaHttp resp = enviarJson("GET", url, null, true, null);
            if (!esExitoHttp(resp.statusCode())) {
                registrarErrorMp("búsqueda de pago PSE", resp.statusCode(), resp.body(), refLimpia);
                return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                        "No se pudo consultar el estado del pago.", null, true);
            }

            JsonNode json = mapper.readTree(resp.body());
            JsonNode results = json.path("results");
            if (!results.isArray() || results.isEmpty()) {
                return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela, null, null, false);
            }

            boolean hayEnProceso = false;
            String ultimoRechazoStatus = "";
            String ultimoRechazoDetail = "";
            for (JsonNode item : results) {
                String status = item.path("status").asText("").trim().toLowerCase(Locale.ROOT);
                String statusDetail = item.path("status_detail").asText("");
                switch (status) {
                    case "approved" -> {
                        return new ResultadoPasarela(EstadoPago.APROBADO, refPasarela, null);
                    }
                    case "rejected", "cancelled", "canceled", "refunded", "charged_back",
                            "failed", "expired", "not_authorized" -> {
                        if (ultimoRechazoStatus.isEmpty()) {
                            ultimoRechazoStatus = status;
                            ultimoRechazoDetail = statusDetail;
                        }
                    }
                    default -> hayEnProceso = true;
                }
            }
            if (hayEnProceso) {
                return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela, null, null, true);
            }
            log.warn("Mercado Pago PSE no aprobado. ref={} status={} statusDetail={}",
                    refPasarela, ultimoRechazoStatus, ultimoRechazoDetail);
            return new ResultadoPasarela(
                    EstadoPago.RECHAZADO,
                    refPasarela,
                    MENSAJE_RECHAZO_GENERICO
            );
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Búsqueda de pago PSE en Mercado Pago interrumpida. ref={}", refPasarela);
            return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                    "No se pudo consultar el estado del pago.", null, true);
        } catch (Exception e) {
            log.warn("Error al buscar pago PSE en Mercado Pago. ref={} causa={}",
                    refPasarela, e.getClass().getSimpleName());
            return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela,
                    "No se pudo consultar el estado del pago.", null, true);
        }
    }

    @Override
    public void expirarIntento(String urlPasarela) {
        if (isBlank(urlPasarela) || isBlank(accessToken)) {
            return;
        }
        try {
            String prefId = extraerPreferenceId(urlPasarela);
            if (isBlank(prefId)) {
                return;
            }
            ObjectNode body = mapper.createObjectNode();
            body.put("expires", true);
            body.put("expiration_date_to", formatearFechaExpiracionMp(FechaColombia.ahora()));
            String url = baseUrl + "/checkout/preferences/" + URLEncoder.encode(prefId, StandardCharsets.UTF_8);
            RespuestaHttp resp = enviarJson("PUT", url, body, true, null);
            if (!esExitoHttp(resp.statusCode())) {
                log.warn("No se pudo expirar preferencia Checkout Pro (prefId={}, httpStatus={}).",
                        prefId, resp.statusCode());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Expiración best-effort de preferencia Checkout Pro interrumpida.");
        } catch (Exception e) {
            log.warn("No se pudo expirar best-effort la preferencia Checkout Pro: {}", e.getClass().getSimpleName());
        }
    }

    /**
     * Solo devuelve {@link EstadoPago#APROBADO} cuando Mercado Pago responde 2xx con reembolso
     * en estado {@code processed} o {@code approved}. En cualquier otro caso lanza
     * {@code 409 REEMBOLSO_NO_DISPONIBLE} para evitar liberar sillas sin devolución.
     */
    @Override
    public ResultadoPasarela reembolsar(String refPasarelaOriginal, BigDecimal valor) {
        if (isBlank(refPasarelaOriginal)) {
            log.warn("Reembolso sin referencia del pago original.");
            throw reembolsoNoDisponible();
        }
        if (valor == null || valor.signum() <= 0) {
            log.warn("Reembolso con valor no válido. ref={}", refPasarelaOriginal);
            throw reembolsoNoDisponible();
        }
        if (isBlank(accessToken)) {
            log.warn("Reembolso sin access token de Mercado Pago configurado. ref={}", refPasarelaOriginal);
            throw reembolsoNoDisponible();
        }
        long monto = valor.setScale(0, RoundingMode.HALF_UP).longValue();
        if (monto <= 0) {
            log.warn("Reembolso con monto redondeado menor o igual a cero. ref={}", refPasarelaOriginal);
            throw reembolsoNoDisponible();
        }

        String refLimpia = refPasarelaOriginal.trim();
        String montoTexto = String.valueOf(monto);
        try {
            String encodedOrder = URLEncoder.encode(refLimpia, StandardCharsets.UTF_8);

            // Paso 1: Consultar la orden para obtener el id de la transacción de pago original
            RespuestaHttp respOrden = enviarJson(
                    "GET", baseUrl + "/v1/orders/" + encodedOrder, null, true, null);
            if (!esExitoHttp(respOrden.statusCode())) {
                registrarErrorMp("consulta orden para reembolso", respOrden.statusCode(), respOrden.body(), refLimpia);
                throw reembolsoNoDisponible();
            }
            JsonNode ordenJson = mapper.readTree(respOrden.body());
            String paymentTxId = normalizarTexto(primerPago(ordenJson).path("id").asText(null));
            if (paymentTxId == null) {
                log.warn("Orden en Mercado Pago sin transacción de pago reembolsable. ref={}", refLimpia);
                throw reembolsoNoDisponible();
            }

            // Paso 2: Solicitar reembolso parcial o total en /v1/orders/{id}/refund
            ObjectNode body = mapper.createObjectNode();
            ArrayNode txs = body.putArray("transactions");
            txs.addObject()
                    .put("id", paymentTxId)
                    .put("amount", montoTexto);

            String urlRefund = baseUrl + "/v1/orders/" + encodedOrder + "/refund";
            String idempotencyKey = "kamino-refund-" + refLimpia + "-" + montoTexto;

            RespuestaHttp respRefund = enviarJson("POST", urlRefund, body, true, idempotencyKey);
            if (!esExitoHttp(respRefund.statusCode())) {
                registrarErrorMp("reembolso", respRefund.statusCode(), respRefund.body(), refLimpia);
                throw reembolsoNoDisponible();
            }

            JsonNode json = mapper.readTree(respRefund.body());
            JsonNode refundNode = ultimoReembolso(json);
            String refundStatus = primerNoVacio(
                    refundNode.path("status").asText(""),
                    json.path("status").asText("")
            );
            if (!"processed".equalsIgnoreCase(refundStatus) && !"approved".equalsIgnoreCase(refundStatus)) {
                log.warn("Mercado Pago no aprobó el reembolso. ref={} status={}", refLimpia, refundStatus);
                throw reembolsoNoDisponible();
            }

            String refundId = normalizarReferencia(refundNode.path("id").asText(null));
            return new ResultadoPasarela(
                    EstadoPago.APROBADO,
                    refundId != null ? refundId : refLimpia,
                    null
            );
        } catch (ApiException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Reembolso en Mercado Pago interrumpido. ref={}", refLimpia);
            throw reembolsoNoDisponible();
        } catch (Exception e) {
            log.warn("Error al reembolsar en Mercado Pago. ref={} causa={}",
                    refLimpia, e.getClass().getSimpleName());
            throw reembolsoNoDisponible();
        }
    }

    private ResultadoPasarela procesarRechazo402(String operacion, String rawBody, Integer idCompra) {
        String orderId = null;
        String statusDetail = "";
        if (!isBlank(rawBody)) {
            try {
                JsonNode errJson = mapper.readTree(rawBody);
                JsonNode data = errJson.path("data");
                orderId = normalizarReferencia(data.path("id").asText(null));
                JsonNode paymentNode = primerPago(data);
                statusDetail = resolverDetalleCrudo(data, paymentNode);
                if (isBlank(statusDetail)) {
                    JsonNode firstErr = errJson.path("errors").path(0);
                    statusDetail = firstErr.path("code").asText("");
                }
            } catch (Exception ignored) {
                statusDetail = "";
            }
        }
        log.warn("Mercado Pago rechazó {} (HTTP 402). idCompra={} ref={} statusDetail={}",
                operacion, idCompra, orderId, statusDetail);
        return new ResultadoPasarela(EstadoPago.RECHAZADO, orderId, MENSAJE_RECHAZO_GENERICO);
    }

    private RespuestaHttp enviarJson(
            String metodo,
            String url,
            ObjectNode cuerpo,
            boolean conBearer,
            String idempotencyKey
    ) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url))
                .timeout(TIMEOUT_PETICION)
                .header("Accept", "application/json");
        if (conBearer) {
            builder.header("Authorization", "Bearer " + accessToken);
        }
        if (!isBlank(idempotencyKey)) {
            builder.header("X-Idempotency-Key", idempotencyKey);
        }
        if ("POST".equals(metodo) || "PUT".equals(metodo)) {
            builder.header("Content-Type", "application/json");
            String payload = cuerpo == null ? "{}" : mapper.writeValueAsString(cuerpo);
            builder.method(metodo, HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8));
        } else {
            builder.GET();
        }

        HttpResponse<String> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        return new RespuestaHttp(response.statusCode(), response.body());
    }

    private void registrarErrorMp(String operacion, int httpStatus, String rawBody, Object referencia) {
        String mpStatus = "";
        String mpMessage = "";
        String mpCause = "";
        if (!isBlank(rawBody)) {
            try {
                JsonNode err = mapper.readTree(rawBody);
                JsonNode errorsArr = err.path("errors");
                if (errorsArr.isArray() && !errorsArr.isEmpty()) {
                    JsonNode primero = errorsArr.get(0);
                    mpStatus = primero.path("code").asText("");
                    mpMessage = acortar(primero.path("message").asText(""), 160);
                    JsonNode details = primero.path("details");
                    if (details.isArray() && !details.isEmpty()) {
                        mpCause = acortar(details.get(0).asText(""), 160);
                    }
                } else {
                    mpStatus = err.path("status").asText("");
                    mpMessage = acortar(err.path("message").asText(""), 160);
                    JsonNode causeNode = err.path("cause");
                    if (causeNode.isArray() && !causeNode.isEmpty()) {
                        JsonNode primera = causeNode.get(0);
                        mpCause = acortar(
                                primera.path("code").asText("") + ":" + primera.path("description").asText(""),
                                160
                        );
                    } else if (!causeNode.isMissingNode() && !causeNode.isNull()) {
                        mpCause = acortar(causeNode.asText(""), 160);
                    }
                }
            } catch (Exception ignored) {
                mpMessage = "respuesta no JSON";
            }
        }
        log.warn("Error Mercado Pago en {} (ref={}): httpStatus={} mpStatus={} message={} cause={}",
                operacion, referencia, httpStatus, mpStatus, mpMessage, mpCause);
    }

    private String resolverCorreoPagador(String correoSolicitud) {
        if (!isBlank(sandboxPayerEmail)) {
            return sandboxPayerEmail;
        }
        if (!isBlank(correoSolicitud)) {
            return correoSolicitud.trim();
        }
        return "comprador@test.com";
    }

    /**
     * Resuelve el código oficial PSE de Mercado Pago Colombia:
     * si llega numérico se respeta; si coincide con alguno de los 8 bancos del formulario Kamino
     * (ignorando mayúsculas, espacios extra y tildes) se mapea; en otro caso usa {@code bancoPseDefecto}.
     */
    String codigoBanco(String banco) {
        if (banco != null) {
            String trimmed = banco.trim();
            if (trimmed.matches("\\d+")) {
                return trimmed;
            }
            String normalizado = normalizarNombreBanco(trimmed);
            String codigoMapeado = BANCOS_PSE_COLOMBIA.get(normalizado);
            if (codigoMapeado != null) {
                return codigoMapeado;
            }
        }
        return bancoPseDefecto;
    }

    private static String normalizarNombreBanco(String nombre) {
        String sinTildes = Normalizer.normalize(nombre, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
        return sinTildes.toLowerCase(Locale.ROOT).trim().replaceAll("\\s+", " ");
    }

    private static JsonNode primerPago(JsonNode ordenJson) {
        return ordenJson.path("transactions").path("payments").path(0);
    }

    private static JsonNode ultimoReembolso(JsonNode refundJson) {
        JsonNode refunds = refundJson.path("transactions").path("refunds");
        if (refunds.isArray() && !refunds.isEmpty()) {
            return refunds.get(refunds.size() - 1);
        }
        return refundJson;
    }

    private static String resolverEstadoCrudo(JsonNode ordenJson, JsonNode paymentNode) {
        return primerNoVacio(paymentNode.path("status").asText(""), ordenJson.path("status").asText(""));
    }

    private static String resolverDetalleCrudo(JsonNode ordenJson, JsonNode paymentNode) {
        return primerNoVacio(
                paymentNode.path("status_detail").asText(""),
                ordenJson.path("status_detail").asText("")
        );
    }

    private static String formatearMontoCop(BigDecimal valor) {
        return valor.setScale(0, RoundingMode.HALF_UP).toPlainString();
    }

    private static String resolverTitularSandbox(String digitosTarjeta, String nombreTitular) {
        if (digitosTarjeta.endsWith("0000")) {
            return "OTHE";
        }
        if (!isBlank(nombreTitular)) {
            String upper = nombreTitular.trim().toUpperCase(Locale.ROOT);
            if (TITULARES_SANDBOX.contains(upper)) {
                return upper;
            }
        }
        return "APRO";
    }

    private static String resolverDocumento(String documento) {
        String digitos = soloDigitos(documento);
        return digitos.isEmpty() ? "1000000000" : digitos;
    }

    private static String marcaTarjeta(String digitos) {
        if (digitos.startsWith("4")) return "visa";
        if (digitos.startsWith("5") || digitos.startsWith("2")) return "master";
        if (digitos.startsWith("34") || digitos.startsWith("37")) return "amex";
        return "visa";
    }

    /** Parsea MM/AA o MM/AAAA de forma segura; si viene vacío usa fecha por defecto; si es inválido retorna null. */
    private static Vencimiento parsearVencimiento(String vence) {
        if (isBlank(vence)) {
            return new Vencimiento(12, 2032);
        }
        String[] partes = vence.trim().split("/");
        if (partes.length != 2) {
            return null;
        }
        String mesTxt = partes[0].trim();
        String anioTxt = partes[1].trim();
        if (!mesTxt.matches("\\d{1,2}") || !(anioTxt.matches("\\d{2}") || anioTxt.matches("\\d{4}"))) {
            return null;
        }
        try {
            int mes = Integer.parseInt(mesTxt);
            int anio = Integer.parseInt(anioTxt);
            if (mes < 1 || mes > 12) {
                return null;
            }
            if (anioTxt.length() == 2) {
                anio += 2000;
            }
            if (anio < 2000 || anio > 2100) {
                return null;
            }
            return new Vencimiento(mes, anio);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static EstadoPago mapearEstado(String statusMp) {
        if (isBlank(statusMp)) {
            return EstadoPago.RECHAZADO;
        }
        return switch (statusMp.trim().toLowerCase(Locale.ROOT)) {
            case "processed", "approved" -> EstadoPago.APROBADO;
            case "processing", "pending", "in_process", "action_required", "authorized", "created" ->
                    EstadoPago.PENDIENTE;
            default -> EstadoPago.RECHAZADO;
        };
    }

    private static ApiException reembolsoNoDisponible() {
        return ApiException.conflict(
                "REEMBOLSO_NO_DISPONIBLE",
                "No fue posible procesar el reembolso en la pasarela."
        );
    }

    private static boolean esExitoHttp(int statusCode) {
        return statusCode >= 200 && statusCode < 300;
    }

    static String normalizarUrlRespuestaPse(String url) {
        if (isBlank(url)) {
            return URL_RESPUESTA_PSE_DEFECTO;
        }
        String candidata = url.trim();
        if (candidata.contains(",")) {
            String primero = candidata.split(",")[0].trim().replaceAll("/+$", "");
            if (primero.isEmpty()) {
                return URL_RESPUESTA_PSE_DEFECTO;
            }
            candidata = primero.endsWith("/pago/respuesta") ? primero : primero + "/pago/respuesta";
        }
        String sinBarrasDobles = candidata.replaceAll("(?<!:)/{2,}", "/").replaceAll("/+$", "");
        return sinBarrasDobles.isEmpty() ? URL_RESPUESTA_PSE_DEFECTO : sinBarrasDobles;
    }

    static String extraerPreferenceId(String urlPasarela) {
        if (isBlank(urlPasarela)) {
            return null;
        }
        try {
            String rawQuery = URI.create(urlPasarela.trim()).getRawQuery();
            if (isBlank(rawQuery)) {
                return null;
            }
            for (String par : rawQuery.split("&")) {
                int idx = par.indexOf('=');
                if (idx > 0 && "pref_id".equals(par.substring(0, idx))) {
                    String decodificado = URLDecoder.decode(par.substring(idx + 1), StandardCharsets.UTF_8).trim();
                    return decodificado.isEmpty() ? null : decodificado;
                }
            }
            return null;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static String formatearFechaExpiracionMp(OffsetDateTime fechaHora) {
        return fechaHora.atZoneSameInstant(FechaColombia.ZONE_BOGOTA).format(FORMATO_EXPIRACION_MP);
    }

    static boolean admiteAutoReturnMercadoPago(String url) {
        if (isBlank(url)) {
            return false;
        }
        try {
            URI uri = URI.create(url.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme())) {
                return false;
            }
            String host = uri.getHost();
            if (isBlank(host)) {
                return false;
            }
            String hostLower = host.trim().toLowerCase(Locale.ROOT);
            return !"localhost".equals(hostLower) && !"127.0.0.1".equals(hostLower);
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    private static String primerNoVacio(String a, String b) {
        return !isBlank(a) ? a : (!isBlank(b) ? b : "");
    }

    private static String soloDigitos(String texto) {
        return texto == null ? "" : texto.replaceAll("\\D", "");
    }

    private static String normalizarTexto(String texto) {
        return isBlank(texto) ? null : texto.trim();
    }

    private static String normalizarReferencia(String ref) {
        String limpia = normalizarTexto(ref);
        return limpia == null ? null : acortar(limpia, MAX_REFERENCIA);
    }

    private static String acortar(String texto, int max) {
        if (texto == null) return "";
        return texto.length() <= max ? texto : texto.substring(0, max);
    }

    private static boolean isBlank(String texto) {
        return texto == null || texto.trim().isEmpty();
    }

    private record Vencimiento(int mes, int anio) {
    }

    private record RespuestaHttp(int statusCode, String body) {
    }
}
