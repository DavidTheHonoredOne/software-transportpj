package com.transporte.pagos.gateway;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.transporte.common.ApiException;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class MercadoPagoSandboxAdapterTest {

    private static final String PUBLIC_KEY = "APP_USR-test-public-key";
    private static final String ACCESS_TOKEN = "APP_USR-test-access-token";
    private static final String SANDBOX_EMAIL = "comprador_test@testuser.com";

    private final ObjectMapper mapper = new ObjectMapper();
    private HttpServer server;
    private MercadoPagoSandboxAdapter adaptador;

    @BeforeEach
    void iniciarServidor() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.start();
        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
        adaptador = new MercadoPagoSandboxAdapter(
                mapper,
                baseUrl,
                PUBLIC_KEY,
                ACCESS_TOKEN,
                "http://localhost:5173/pago/respuesta",
                "1007",
                SANDBOX_EMAIL
        );
    }

    @AfterEach
    void detenerServidor() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    void cobrarTarjetaAprobadaTokenizaYCreaOrdenConIdempotencyKey() {
        AtomicReference<String> queryToken = new AtomicReference<>();
        AtomicReference<JsonNode> bodyToken = new AtomicReference<>();
        AtomicReference<String> authHeader = new AtomicReference<>();
        AtomicReference<String> idempotencyHeader = new AtomicReference<>();
        AtomicReference<JsonNode> bodyOrden = new AtomicReference<>();

        server.createContext("/v1/card_tokens", ex -> {
            queryToken.set(ex.getRequestURI().getRawQuery());
            bodyToken.set(leerJson(ex));
            responderJson(ex, 201, "{\"id\":\"tok_mp_12345\"}");
        });
        server.createContext("/v1/orders", ex -> {
            authHeader.set(ex.getRequestHeaders().getFirst("Authorization"));
            idempotencyHeader.set(ex.getRequestHeaders().getFirst("X-Idempotency-Key"));
            bodyOrden.set(leerJson(ex));
            responderJson(ex, 201, """
                    {
                      "id": "ORDTST01M977CMTW9V0TY2HZXGAABQVT",
                      "status": "processed",
                      "status_detail": "accredited",
                      "transactions": {
                        "payments": [
                          {
                            "id": "PAY01M977CMVDQWMV4M0948PSE225",
                            "status": "processed",
                            "status_detail": "accredited"
                          }
                        ]
                      }
                    }
                    """);
        });

        SolicitudCobroPasarela sol = new SolicitudCobroPasarela(
                42, MetodoPago.TARJETA, new BigDecimal("70000"),
                "4111 1111 1111 1111", null, null,
                "usuario@gmail.com", "Ana Perez", "1090123456",
                "12/28", "123", "Ana Perez", 2
        );

        ResultadoPasarela res = adaptador.cobrar(sol);

        assertThat(res.estado()).isEqualTo(EstadoPago.APROBADO);
        assertThat(res.referencia()).isEqualTo("ORDTST01M977CMTW9V0TY2HZXGAABQVT");
        assertThat(res.mensaje()).isNull();
        assertThat(res.redirectUrl()).isNull();

        assertThat(queryToken.get()).contains("public_key=" + PUBLIC_KEY);
        assertThat(bodyToken.get().path("card_number").asText()).isEqualTo("4111111111111111");
        assertThat(bodyToken.get().path("expiration_month").asInt()).isEqualTo(12);
        assertThat(bodyToken.get().path("expiration_year").asInt()).isEqualTo(2028);
        assertThat(bodyToken.get().path("cardholder").path("name").asText()).isEqualTo("APRO");

        assertThat(authHeader.get()).isEqualTo("Bearer " + ACCESS_TOKEN);
        assertThat(idempotencyHeader.get()).startsWith("kamino-card-42-");
        assertThat(bodyOrden.get().path("type").asText()).isEqualTo("online");
        assertThat(bodyOrden.get().path("processing_mode").asText()).isEqualTo("automatic");
        assertThat(bodyOrden.get().path("total_amount").asText()).isEqualTo("70000");
        assertThat(bodyOrden.get().path("payer").path("email").asText()).isEqualTo(SANDBOX_EMAIL);

        JsonNode payment = bodyOrden.get().path("transactions").path("payments").path(0);
        assertThat(payment.path("amount").asText()).isEqualTo("70000");
        assertThat(payment.path("payment_method").path("id").asText()).isEqualTo("visa");
        assertThat(payment.path("payment_method").path("type").asText()).isEqualTo("credit_card");
        assertThat(payment.path("payment_method").path("token").asText()).isEqualTo("tok_mp_12345");
        assertThat(payment.path("payment_method").path("installments").asInt()).isEqualTo(2);
    }

    @Test
    void cobrarTarjetaTerminadaEn0000EnviaOtheYMapeaRechazoHttp402() {
        AtomicReference<JsonNode> bodyToken = new AtomicReference<>();

        server.createContext("/v1/card_tokens", ex -> {
            bodyToken.set(leerJson(ex));
            responderJson(ex, 201, "{\"id\":\"tok_mp_rechazo\"}");
        });
        server.createContext("/v1/orders", ex -> responderJson(ex, 402, """
                {
                  "errors": [{"code": "failed", "message": "The following transactions failed"}],
                  "data": {
                    "id": "ORDTST01M977CRSS14E3S7B5NKYB8JYN",
                    "status": "failed",
                    "status_detail": "failed",
                    "transactions": {
                      "payments": [
                        {
                          "id": "PAY01M977CRT6KPTKVAPZFHPT8STZ",
                          "status": "failed",
                          "status_detail": "rejected_by_issuer"
                        }
                      ]
                    }
                  }
                }
                """));

        SolicitudCobroPasarela sol = new SolicitudCobroPasarela(
                55, MetodoPago.TARJETA, new BigDecimal("45000"),
                "4111111111110000", null, null,
                "cliente@kamino.test", "Carlos Ruiz", "1090000111",
                "05/2029", "321", "Carlos Ruiz", 1
        );

        ResultadoPasarela res = adaptador.cobrar(sol);

        assertThat(bodyToken.get().path("cardholder").path("name").asText()).isEqualTo("OTHE");
        assertThat(bodyToken.get().path("expiration_month").asInt()).isEqualTo(5);
        assertThat(bodyToken.get().path("expiration_year").asInt()).isEqualTo(2029);
        assertThat(res.estado()).isEqualTo(EstadoPago.RECHAZADO);
        assertThat(res.referencia()).isEqualTo("ORDTST01M977CRSS14E3S7B5NKYB8JYN");
        assertThat(res.mensaje())
                .isEqualTo("No pudimos procesar tu pago. Verifica los datos ingresados o intenta con otro medio de pago.")
                .doesNotContain("rejected_by_issuer")
                .doesNotContain("insufficient_amount");
    }

    @Test
    void cobrarTarjetaRespetaTitularSandboxExplicitoYRechazaVencimientoInvalido() {
        AtomicReference<JsonNode> bodyToken = new AtomicReference<>();
        server.createContext("/v1/card_tokens", ex -> {
            bodyToken.set(leerJson(ex));
            responderJson(ex, 201, "{\"id\":\"tok_mp_fund\"}");
        });
        server.createContext("/v1/orders", ex -> responderJson(ex, 402, """
                {
                  "data": {
                    "id": "ORDTST_FUND_1",
                    "status": "failed",
                    "transactions": {
                      "payments": [{"id": "PAY_FUND", "status": "failed", "status_detail": "insufficient_amount"}]
                    }
                  }
                }
                """));

        SolicitudCobroPasarela solFund = new SolicitudCobroPasarela(
                56, MetodoPago.TARJETA, new BigDecimal("35000"),
                "5254133674403564", null, null,
                "cliente@kamino.test", "Luis", "1090000111",
                "08/29", "456", "FUND", 1
        );
        ResultadoPasarela resFund = adaptador.cobrar(solFund);
        assertThat(bodyToken.get().path("cardholder").path("name").asText()).isEqualTo("FUND");
        assertThat(resFund.estado()).isEqualTo(EstadoPago.RECHAZADO);
        assertThat(resFund.mensaje())
                .isEqualTo("No pudimos procesar tu pago. Verifica los datos ingresados o intenta con otro medio de pago.")
                .doesNotContain("insufficient_amount")
                .doesNotContain("rejected_by_issuer");

        SolicitudCobroPasarela solVenceMal = new SolicitudCobroPasarela(
                57, MetodoPago.TARJETA, new BigDecimal("35000"),
                "4111111111111111", null, null,
                "cliente@kamino.test", "Luis", "1090000111",
                "13/28", "456", "APRO", 1
        );
        ResultadoPasarela resVenceMal = adaptador.cobrar(solVenceMal);
        assertThat(resVenceMal.estado()).isEqualTo(EstadoPago.RECHAZADO);
        assertThat(resVenceMal.mensaje()).hasSizeLessThanOrEqualTo(255);
    }

    @Test
    void cobrarPseCreaPreferenciaCheckoutProYDevuelveRedirectUrl() {
        List<JsonNode> preferencias = new ArrayList<>();
        AtomicReference<String> authHeader = new AtomicReference<>();
        AtomicReference<String> ultimoIdempotency = new AtomicReference<>();

        server.createContext("/checkout/preferences", ex -> {
            assertThat(ex.getRequestMethod()).isEqualTo("POST");
            authHeader.set(ex.getRequestHeaders().getFirst("Authorization"));
            ultimoIdempotency.set(ex.getRequestHeaders().getFirst("X-Idempotency-Key"));
            JsonNode reqBody = leerJson(ex);
            preferencias.add(reqBody);
            if (preferencias.size() == 1) {
                responderJson(ex, 201, """
                        {
                          "id": "3907696783-pref-sandbox",
                          "init_point": "https://www.mercadopago.com.co/checkout/v1/redirect?pref_id=3907696783-pref-sandbox",
                          "sandbox_init_point": "https://sandbox.mercadopago.com.co/checkout/v1/redirect?pref_id=3907696783-pref-sandbox"
                        }
                        """);
            } else {
                responderJson(ex, 201, """
                        {
                          "id": "3907696783-pref-fallback",
                          "init_point": "https://www.mercadopago.com.co/checkout/v1/redirect?pref_id=3907696783-pref-fallback",
                          "sandbox_init_point": ""
                        }
                        """);
            }
        });

        SolicitudCobroPasarela sol = new SolicitudCobroPasarela(
                77, MetodoPago.PSE, new BigDecimal("80000"),
                null, null, null,
                "cliente@kamino.test", "Ana Gómez", "1090123456",
                null, null, null, null
        );
        ResultadoPasarela res = adaptador.cobrar(sol);

        assertThat(res.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(res.referencia()).startsWith("TRANSP-77-");
        assertThat(res.redirectUrl())
                .isEqualTo("https://sandbox.mercadopago.com.co/checkout/v1/redirect?pref_id=3907696783-pref-sandbox");
        assertThat(res.mensaje()).isNull();
        assertThat(authHeader.get()).isEqualTo("Bearer " + ACCESS_TOKEN);
        assertThat(ultimoIdempotency.get()).startsWith("kamino-pse-77-");

        JsonNode pref = preferencias.get(0);
        assertThat(pref.path("items").path(0).path("title").asText()).isEqualTo("Compra Kamino #77");
        assertThat(pref.path("items").path(0).path("quantity").asInt()).isEqualTo(1);
        assertThat(pref.path("items").path(0).path("currency_id").asText()).isEqualTo("COP");
        assertThat(pref.path("items").path(0).path("unit_price").asLong()).isEqualTo(80000L);
        assertThat(pref.has("payer")).isFalse();
        assertThat(pref.path("external_reference").asText()).isEqualTo(res.referencia());
        assertThat(pref.path("statement_descriptor").asText()).isEqualTo("KAMINO");
        assertThat(pref.path("payment_methods").path("default_payment_method_id").asText()).isEqualTo("pse");
        List<String> tiposExcluidos = new ArrayList<>();
        pref.path("payment_methods").path("excluded_payment_types")
                .forEach(n -> tiposExcluidos.add(n.path("id").asText()));
        assertThat(tiposExcluidos)
                .containsExactlyInAnyOrder("credit_card", "debit_card", "ticket", "prepaid_card", "atm")
                .doesNotContain("account_money", "bank_transfer");
        List<String> metodosExcluidos = new ArrayList<>();
        pref.path("payment_methods").path("excluded_payment_methods")
                .forEach(n -> metodosExcluidos.add(n.path("id").asText()));
        assertThat(metodosExcluidos).containsExactly("boton_bancolombia");
        assertThat(pref.path("back_urls").path("success").asText()).isEqualTo("http://localhost:5173/pago/respuesta");
        assertThat(pref.path("back_urls").path("failure").asText()).isEqualTo("http://localhost:5173/pago/respuesta");
        assertThat(pref.path("back_urls").path("pending").asText()).isEqualTo("http://localhost:5173/pago/respuesta");
        assertThat(pref.has("auto_return")).isFalse();

        // Respaldo a init_point cuando sandbox_init_point viene vacío
        ResultadoPasarela resFallback = adaptador.cobrar(sol);
        assertThat(resFallback.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(resFallback.redirectUrl())
                .isEqualTo("https://www.mercadopago.com.co/checkout/v1/redirect?pref_id=3907696783-pref-fallback");

        // Con URL pública https:// (producción) sí incluye auto_return=approved junto con back_urls
        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
        MercadoPagoSandboxAdapter adaptadorHttps = new MercadoPagoSandboxAdapter(
                mapper,
                baseUrl,
                PUBLIC_KEY,
                ACCESS_TOKEN,
                "https://software-transportpj.vercel.app/pago/respuesta",
                "1007",
                SANDBOX_EMAIL
        );
        ResultadoPasarela resHttps = adaptadorHttps.cobrar(sol);
        assertThat(resHttps.estado()).isEqualTo(EstadoPago.PENDIENTE);
        JsonNode prefHttps = preferencias.get(2);
        assertThat(prefHttps.path("back_urls").path("success").asText())
                .isEqualTo("https://software-transportpj.vercel.app/pago/respuesta");
        assertThat(prefHttps.path("back_urls").path("pending").asText())
                .isEqualTo("https://software-transportpj.vercel.app/pago/respuesta");
        assertThat(prefHttps.path("back_urls").path("failure").asText())
                .isEqualTo("https://software-transportpj.vercel.app/pago/respuesta");
        assertThat(prefHttps.path("auto_return").asText()).isEqualTo("approved");
    }

    @Test
    void mapeaTodosLosOchoBancosPseIgnorandoTildesMayusculasYEspacios() {
        assertThat(adaptador.codigoBanco("Bancolombia")).isEqualTo("1007");
        assertThat(adaptador.codigoBanco("Banco de Bogotá")).isEqualTo("1001");
        assertThat(adaptador.codigoBanco("  banco   de   bogota ")).isEqualTo("1001");
        assertThat(adaptador.codigoBanco("Davivienda")).isEqualTo("1051");
        assertThat(adaptador.codigoBanco("BBVA Colombia")).isEqualTo("1013");
        assertThat(adaptador.codigoBanco("bbva")).isEqualTo("1013");
        assertThat(adaptador.codigoBanco("Banco de Occidente")).isEqualTo("1023");
        assertThat(adaptador.codigoBanco("Banco Popular")).isEqualTo("1002");
        assertThat(adaptador.codigoBanco("Banco Caja Social")).isEqualTo("1032");
        assertThat(adaptador.codigoBanco("Nequi")).isEqualTo("1507");
        assertThat(adaptador.codigoBanco("1052")).isEqualTo("1052");
        assertThat(adaptador.codigoBanco("Banco Desconocido")).isEqualTo("1007");
        assertThat(adaptador.codigoBanco(null)).isEqualTo("1007");
    }

    @Test
    void cobrarPseSinRedirectUrlDevuelveRechazado() {
        server.createContext("/checkout/preferences", ex -> responderJson(ex, 201, """
                {
                  "id": "3907696783-pref-vacia",
                  "init_point": "",
                  "sandbox_init_point": ""
                }
                """));

        SolicitudCobroPasarela sol = new SolicitudCobroPasarela(
                79, MetodoPago.PSE, new BigDecimal("40000"),
                null, "Bancolombia", "natural",
                "cliente@kamino.test", "Ana", "1090123456",
                null, null, null, null
        );

        ResultadoPasarela res = adaptador.cobrar(sol);

        assertThat(res.estado()).isEqualTo(EstadoPago.RECHAZADO);
        assertThat(res.redirectUrl()).isNull();
        assertThat(res.mensaje()).isNotBlank().hasSizeLessThanOrEqualTo(255);
    }

    @Test
    void consultarEstadoPsePorExternalReferenceUsaPaymentsSearch() {
        server.createContext("/v1/payments/search", ex -> {
            assertThat(ex.getRequestMethod()).isEqualTo("GET");
            assertThat(ex.getRequestHeaders().getFirst("Authorization")).isEqualTo("Bearer " + ACCESS_TOKEN);
            String query = ex.getRequestURI().getRawQuery();
            assertThat(query).contains("sort=date_created").contains("criteria=desc");
            if (query.contains("external_reference=TRANSP-100-OK")) {
                responderJson(ex, 200, """
                        {"results":[{"id":1356769413,"status":"approved","status_detail":"accredited"}]}
                        """);
            } else if (query.contains("external_reference=TRANSP-100-REJ")) {
                responderJson(ex, 200, """
                        {"results":[{"id":1356769414,"status":"rejected","status_detail":"cc_rejected_other_reason"}]}
                        """);
            } else if (query.contains("external_reference=TRANSP-100-NOTAUTH")) {
                responderJson(ex, 200, """
                        {"results":[{"id":1356769416,"status":"not_authorized","status_detail":"NOT_AUTHORIZED"}]}
                        """);
            } else if (query.contains("external_reference=TRANSP-100-EMPTY")) {
                responderJson(ex, 200, "{\"results\":[]}");
            } else {
                responderJson(ex, 200, """
                        {"results":[{"id":1356769415,"status":"in_process","status_detail":"pending_waiting_transfer"}]}
                        """);
            }
        });

        ResultadoPasarela rOk = adaptador.consultarEstado("TRANSP-100-OK", OffsetDateTime.now());
        ResultadoPasarela rRej = adaptador.consultarEstado("TRANSP-100-REJ", OffsetDateTime.now());
        ResultadoPasarela rNotAuth = adaptador.consultarEstado("TRANSP-100-NOTAUTH", OffsetDateTime.now());
        ResultadoPasarela rEmpty = adaptador.consultarEstado("TRANSP-100-EMPTY", OffsetDateTime.now());
        ResultadoPasarela rPend = adaptador.consultarEstado("TRANSP-100-PEND", OffsetDateTime.now());

        assertThat(rOk.estado()).isEqualTo(EstadoPago.APROBADO);
        assertThat(rOk.referencia()).isEqualTo("TRANSP-100-OK");
        assertThat(rOk.mensaje()).isNull();

        assertThat(rRej.estado()).isEqualTo(EstadoPago.RECHAZADO);
        assertThat(rRej.mensaje())
                .isEqualTo("No pudimos procesar tu pago. Verifica los datos ingresados o intenta con otro medio de pago.")
                .doesNotContain("cc_rejected_other_reason");

        assertThat(rNotAuth.estado()).isEqualTo(EstadoPago.RECHAZADO);
        assertThat(rNotAuth.mensaje())
                .isEqualTo("No pudimos procesar tu pago. Verifica los datos ingresados o intenta con otro medio de pago.")
                .doesNotContain("NOT_AUTHORIZED");

        assertThat(rEmpty.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(rEmpty.mensaje()).isNull();
        assertThat(rEmpty.enProcesoBancario()).isFalse();

        assertThat(rPend.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(rPend.mensaje()).isNull();
        assertThat(rPend.enProcesoBancario()).isTrue();
    }

    @Test
    void consultarEstadoPsePriorizaApprovedSobreInProcessYRejectedEnMultiplesResultados() {
        server.createContext("/v1/payments/search", ex -> {
            String query = ex.getRequestURI().getRawQuery();
            if (query.contains("external_reference=TRANSP-200-REJ-APRO")) {
                responderJson(ex, 200, """
                        {
                          "results": [
                            {"id": 2002, "status": "rejected", "status_detail": "cc_rejected_other_reason"},
                            {"id": 2001, "status": "approved", "status_detail": "accredited"}
                          ]
                        }
                        """);
            } else if (query.contains("external_reference=TRANSP-200-REJ-INPROC")) {
                responderJson(ex, 200, """
                        {
                          "results": [
                            {"id": 2004, "status": "cancelled", "status_detail": "expired"},
                            {"id": 2003, "status": "in_process", "status_detail": "pending_waiting_transfer"}
                          ]
                        }
                        """);
            } else {
                responderJson(ex, 200, """
                        {
                          "results": [
                            {"id": 2006, "status": "rejected", "status_detail": "bank_error"},
                            {"id": 2005, "status": "cancelled", "status_detail": "by_payer"}
                          ]
                        }
                        """);
            }
        });

        ResultadoPasarela rAprobado = adaptador.consultarEstado("TRANSP-200-REJ-APRO", OffsetDateTime.now());
        ResultadoPasarela rEnProceso = adaptador.consultarEstado("TRANSP-200-REJ-INPROC", OffsetDateTime.now());
        ResultadoPasarela rRechazado = adaptador.consultarEstado("TRANSP-200-ALL-REJ", OffsetDateTime.now());

        assertThat(rAprobado.estado()).isEqualTo(EstadoPago.APROBADO);
        assertThat(rAprobado.mensaje()).isNull();

        assertThat(rEnProceso.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(rEnProceso.enProcesoBancario()).isTrue();

        assertThat(rRechazado.estado()).isEqualTo(EstadoPago.RECHAZADO);
        assertThat(rRechazado.enProcesoBancario()).isFalse();
        assertThat(rRechazado.mensaje())
                .isEqualTo("No pudimos procesar tu pago. Verifica los datos ingresados o intenta con otro medio de pago.")
                .doesNotContain("bank_error");
    }

    @Test
    void cobrarPseEnviaExpiracionYExpirarIntentoEsBestEffort() {
        AtomicReference<JsonNode> bodyCreacion = new AtomicReference<>();
        AtomicReference<JsonNode> bodyExpiracion = new AtomicReference<>();
        AtomicReference<String> metodoExpiracion = new AtomicReference<>();

        server.createContext("/checkout/preferences", ex -> {
            String path = ex.getRequestURI().getPath();
            if ("POST".equals(ex.getRequestMethod()) && "/checkout/preferences".equals(path)) {
                bodyCreacion.set(leerJson(ex));
                responderJson(ex, 201, """
                        {
                          "id": "pref-exp-1",
                          "sandbox_init_point": "https://sandbox.mercadopago.com.co/checkout/v1/redirect?pref_id=pref-exp-1"
                        }
                        """);
            } else if ("PUT".equals(ex.getRequestMethod()) && "/checkout/preferences/pref-exp-1".equals(path)) {
                metodoExpiracion.set(ex.getRequestMethod());
                bodyExpiracion.set(leerJson(ex));
                responderJson(ex, 200, "{\"id\":\"pref-exp-1\"}");
            } else {
                responderJson(ex, 500, "{\"message\":\"internal_error\"}");
            }
        });

        OffsetDateTime expiraEn = OffsetDateTime.parse("2026-12-08T15:30:00-05:00");
        SolicitudCobroPasarela sol = new SolicitudCobroPasarela(
                88, MetodoPago.PSE, new BigDecimal("60000"),
                null, null, null,
                "cliente@kamino.test", "Ana", "1090123456",
                null, null, null, null,
                expiraEn
        );

        ResultadoPasarela res = adaptador.cobrar(sol);
        assertThat(res.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(bodyCreacion.get().path("expires").asBoolean()).isTrue();
        assertThat(bodyCreacion.get().path("expiration_date_to").asText())
                .isEqualTo("2026-12-08T15:30:00.000-05:00");

        adaptador.expirarIntento(res.redirectUrl());
        assertThat(metodoExpiracion.get()).isEqualTo("PUT");
        assertThat(bodyExpiracion.get().path("expires").asBoolean()).isTrue();
        assertThat(bodyExpiracion.get().path("expiration_date_to").asText()).isNotBlank();

        // Best-effort: nunca lanza excepción ante HTTP 500, URL sin pref_id o malformada
        adaptador.expirarIntento("https://sandbox.mercadopago.com.co/checkout/v1/redirect?pref_id=pref-falla-500");
        adaptador.expirarIntento("https://sandbox.mercadopago.com.co/checkout/v1/redirect");
        adaptador.expirarIntento(":::url-invalida:::");
        adaptador.expirarIntento(null);
    }

    @Test
    void normalizaUrlRespuestaPseConBarrasDoblesYListaCsv() {
        assertThat(MercadoPagoSandboxAdapter.normalizarUrlRespuestaPse(
                "https://software-transportpj.vercel.app//pago/respuesta"))
                .isEqualTo("https://software-transportpj.vercel.app/pago/respuesta");
        assertThat(MercadoPagoSandboxAdapter.normalizarUrlRespuestaPse(
                "https://software-transportpj.vercel.app///pago/respuesta/"))
                .isEqualTo("https://software-transportpj.vercel.app/pago/respuesta");
        assertThat(MercadoPagoSandboxAdapter.normalizarUrlRespuestaPse(
                "https://software-transportpj.vercel.app/, http://localhost:5173/pago/respuesta"))
                .isEqualTo("https://software-transportpj.vercel.app/pago/respuesta");
        assertThat(MercadoPagoSandboxAdapter.normalizarUrlRespuestaPse("   "))
                .isEqualTo("http://localhost:5173/pago/respuesta");

        AtomicReference<JsonNode> prefBody = new AtomicReference<>();
        server.createContext("/checkout/preferences", ex -> {
            prefBody.set(leerJson(ex));
            responderJson(ex, 201, """
                    {
                      "id": "pref-norm-1",
                      "sandbox_init_point": "https://sandbox.mercadopago.com.co/checkout/v1/redirect?pref_id=pref-norm-1"
                    }
                    """);
        });

        String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
        MercadoPagoSandboxAdapter adaptadorConBarraDoble = new MercadoPagoSandboxAdapter(
                mapper,
                baseUrl,
                PUBLIC_KEY,
                ACCESS_TOKEN,
                "https://software-transportpj.vercel.app//pago/respuesta",
                "1007",
                SANDBOX_EMAIL
        );
        SolicitudCobroPasarela sol = new SolicitudCobroPasarela(
                91, MetodoPago.PSE, new BigDecimal("40000"), null, null, null
        );
        ResultadoPasarela res = adaptadorConBarraDoble.cobrar(sol);
        assertThat(res.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(prefBody.get().path("back_urls").path("success").asText())
                .isEqualTo("https://software-transportpj.vercel.app/pago/respuesta");
        assertThat(prefBody.get().path("auto_return").asText()).isEqualTo("approved");
    }

    @Test
    void consultarEstadoMapeaProcessedProcessingFailedYErrorHttp500() {
        server.createContext("/v1/orders/ORD_OK", ex -> {
            assertThat(ex.getRequestMethod()).isEqualTo("GET");
            assertThat(ex.getRequestHeaders().getFirst("Authorization")).isEqualTo("Bearer " + ACCESS_TOKEN);
            responderJson(ex, 200, """
                    {"id":"ORD_OK","status":"processed","transactions":{"payments":[{"status":"processed"}]}}
                    """);
        });
        server.createContext("/v1/orders/ORD_PEND", ex -> responderJson(ex, 200, """
                {"id":"ORD_PEND","status":"processing","transactions":{"payments":[{"status":"action_required"}]}}
                """));
        server.createContext("/v1/orders/ORD_FAIL", ex -> responderJson(ex, 200, """
                {"id":"ORD_FAIL","status":"failed","transactions":{"payments":[{"status":"failed","status_detail":"processing_error"}]}}
                """));
        server.createContext("/v1/orders/ORD_ERR", ex ->
                responderJson(ex, 500, "{\"errors\":[{\"code\":\"internal_error\",\"message\":\"boom\"}]}"));

        ResultadoPasarela r1 = adaptador.consultarEstado("ORD_OK", OffsetDateTime.now());
        ResultadoPasarela r2 = adaptador.consultarEstado("ORD_PEND", OffsetDateTime.now());
        ResultadoPasarela r3 = adaptador.consultarEstado("ORD_FAIL", OffsetDateTime.now());
        ResultadoPasarela r4 = adaptador.consultarEstado("ORD_ERR", OffsetDateTime.now());

        assertThat(r1.estado()).isEqualTo(EstadoPago.APROBADO);
        assertThat(r1.mensaje()).isNull();

        assertThat(r2.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(r2.mensaje()).isNull();
        assertThat(r2.enProcesoBancario()).isTrue();

        assertThat(r3.estado()).isEqualTo(EstadoPago.RECHAZADO);
        assertThat(r3.mensaje())
                .isEqualTo("No pudimos procesar tu pago. Verifica los datos ingresados o intenta con otro medio de pago.")
                .doesNotContain("processing_error");
        assertThat(r3.enProcesoBancario()).isFalse();

        assertThat(r4.estado()).isEqualTo(EstadoPago.PENDIENTE);
        assertThat(r4.mensaje()).isNotBlank().hasSizeLessThanOrEqualTo(255);
        assertThat(r4.enProcesoBancario()).isTrue();
    }

    @Test
    void reembolsarParcialAprobadoConsultaOrdenYEnviaRefundConIdempotencyKey() {
        AtomicReference<String> idempotencyHeader = new AtomicReference<>();
        AtomicReference<JsonNode> bodyRefund = new AtomicReference<>();

        server.createContext("/v1/orders/ORD_REF_OK", ex -> {
            String path = ex.getRequestURI().getPath();
            if ("GET".equals(ex.getRequestMethod()) && "/v1/orders/ORD_REF_OK".equals(path)) {
                responderJson(ex, 200, """
                        {
                          "id": "ORD_REF_OK",
                          "status": "processed",
                          "transactions": {
                            "payments": [{"id": "PAY_ORIG_1", "status": "processed"}]
                          }
                        }
                        """);
            } else if ("POST".equals(ex.getRequestMethod()) && "/v1/orders/ORD_REF_OK/refund".equals(path)) {
                assertThat(ex.getRequestHeaders().getFirst("Authorization")).isEqualTo("Bearer " + ACCESS_TOKEN);
                idempotencyHeader.set(ex.getRequestHeaders().getFirst("X-Idempotency-Key"));
                bodyRefund.set(leerJson(ex));
                responderJson(ex, 201, """
                        {
                          "id": "ORD_REF_OK",
                          "status": "processed",
                          "status_detail": "partially_refunded",
                          "transactions": {
                            "refunds": [
                              {"id": "REF01M977CPN5FK6B8D70XHEQXY47", "transaction_id": "PAY_ORIG_1", "amount": "45000", "status": "processed"}
                            ]
                          }
                        }
                        """);
            } else {
                responderJson(ex, 404, "{}");
            }
        });

        ResultadoPasarela res = adaptador.reembolsar("ORD_REF_OK", new BigDecimal("45000"));

        assertThat(res.estado()).isEqualTo(EstadoPago.APROBADO);
        assertThat(res.referencia()).isEqualTo("REF01M977CPN5FK6B8D70XHEQXY47");
        assertThat(res.mensaje()).isNull();
        assertThat(idempotencyHeader.get()).isEqualTo("kamino-refund-ORD_REF_OK-45000");
        assertThat(bodyRefund.get().path("transactions").path(0).path("id").asText()).isEqualTo("PAY_ORIG_1");
        assertThat(bodyRefund.get().path("transactions").path(0).path("amount").asText()).isEqualTo("45000");
    }

    @Test
    void reembolsarRechazadoOInvalidoLanza409ReembolsoNoDisponible() {
        server.createContext("/v1/orders/ORD_REF_400", ex -> {
            if ("GET".equals(ex.getRequestMethod())) {
                responderJson(ex, 200, "{\"id\":\"ORD_REF_400\",\"transactions\":{\"payments\":[{\"id\":\"PAY_1\"}]}}");
            } else {
                responderJson(ex, 400, "{\"errors\":[{\"code\":\"cannot_refund\",\"message\":\"cannot refund\"}]}");
            }
        });
        server.createContext("/v1/orders/ORD_REF_FAIL", ex -> {
            if ("GET".equals(ex.getRequestMethod())) {
                responderJson(ex, 200, "{\"id\":\"ORD_REF_FAIL\",\"transactions\":{\"payments\":[{\"id\":\"PAY_2\"}]}}");
            } else {
                responderJson(ex, 201, "{\"id\":\"ORD_REF_FAIL\",\"transactions\":{\"refunds\":[{\"id\":\"REF_2\",\"status\":\"failed\"}]}}");
            }
        });

        assertReembolsoNoDisponible(() -> adaptador.reembolsar("ORD_REF_400", new BigDecimal("20000")));
        assertReembolsoNoDisponible(() -> adaptador.reembolsar("ORD_REF_FAIL", new BigDecimal("20000")));
        assertReembolsoNoDisponible(() -> adaptador.reembolsar("   ", new BigDecimal("10000")));
        assertReembolsoNoDisponible(() -> adaptador.reembolsar(null, new BigDecimal("10000")));
        assertReembolsoNoDisponible(() -> adaptador.reembolsar("ORD_REF_OK", BigDecimal.ZERO));
        assertReembolsoNoDisponible(() -> adaptador.reembolsar("ORD_REF_OK", new BigDecimal("-5")));
        assertReembolsoNoDisponible(() -> adaptador.reembolsar("ORD_REF_OK", null));
    }

    @Test
    void retrocompatibilidadConstructoresResultadoYSolicitud() {
        ResultadoPasarela rViejo = new ResultadoPasarela(EstadoPago.APROBADO, "REF-1", null);
        assertThat(rViejo.estado()).isEqualTo(EstadoPago.APROBADO);
        assertThat(rViejo.referencia()).isEqualTo("REF-1");
        assertThat(rViejo.mensaje()).isNull();
        assertThat(rViejo.redirectUrl()).isNull();

        ResultadoPasarela rNuevo = new ResultadoPasarela(
                EstadoPago.PENDIENTE, "REF-2", null, "https://banco.test/pse");
        assertThat(rNuevo.redirectUrl()).isEqualTo("https://banco.test/pse");

        SolicitudCobroPasarela s = new SolicitudCobroPasarela(
                7, MetodoPago.TARJETA, new BigDecimal("50000"),
                "4111111111111111", null, null);
        assertThat(s.idCompra()).isEqualTo(7);
        assertThat(s.numeroTarjeta()).isEqualTo("4111111111111111");
        assertThat(s.correo()).isNull();
        assertThat(s.cvv()).isNull();
        assertThat(s.vencimientoTarjeta()).isNull();
        assertThat(s.cuotas()).isNull();
    }

    private void assertReembolsoNoDisponible(org.assertj.core.api.ThrowableAssert.ThrowingCallable accion) {
        assertThatThrownBy(accion)
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(api.getCodigo()).isEqualTo("REEMBOLSO_NO_DISPONIBLE");
                });
    }

    private JsonNode leerJson(HttpExchange ex) throws IOException {
        byte[] bytes = ex.getRequestBody().readAllBytes();
        return mapper.readTree(new String(bytes, StandardCharsets.UTF_8));
    }

    private void responderJson(HttpExchange ex, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = ex.getResponseBody()) {
            out.write(bytes);
        }
    }
}
