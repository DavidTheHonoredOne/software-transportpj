package com.transporte.pagos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import com.transporte.common.FechaColombia;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.repository.PagoRepository;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.repository.CompraRepository;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class PagosPendientesIntegracionTest {

    private static HttpServer mpServer;
    private static final Map<String, String> ESTADO_POR_EXTERNAL_REF = new ConcurrentHashMap<>();
    private static final Set<String> PREFS_EXPIRADAS = ConcurrentHashMap.newKeySet();
    private static final AtomicReference<String> ULTIMO_BODY_PREFERENCIA = new AtomicReference<>();
    private static final AtomicInteger PREF_SEQ = new AtomicInteger(1);

    static {
        try {
            mpServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            mpServer.createContext("/checkout/preferences", PagosPendientesIntegracionTest::manejarPreferencia);
            mpServer.createContext("/v1/payments/search", PagosPendientesIntegracionTest::manejarBusquedaPagos);
            mpServer.start();
        } catch (IOException ex) {
            throw new ExceptionInInitializerError(ex);
        }
    }

    @DynamicPropertySource
    static void configurarMercadoPagoMock(DynamicPropertyRegistry registry) {
        String baseUrl = "http://127.0.0.1:" + mpServer.getAddress().getPort();
        registry.add("app.pasarela.proveedor", () -> "mercadopago");
        registry.add("app.mercadopago.base-url", () -> baseUrl);
        registry.add("app.mercadopago.public-key", () -> "APP_USR-test-public-key");
        registry.add("app.mercadopago.access-token", () -> "APP_USR-test-access-token");
        registry.add("app.mercadopago.pse-url-respuesta", () -> "http://localhost:5173/pago/respuesta");
    }

    @AfterAll
    static void detenerServidor() {
        if (mpServer != null) {
            mpServer.stop(0);
        }
    }

    @BeforeEach
    void limpiarEstadosMp() {
        ESTADO_POR_EXTERNAL_REF.clear();
        PREFS_EXPIRADAS.clear();
        ULTIMO_BODY_PREFERENCIA.set(null);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PagoRepository pagoRepository;

    @Autowired
    private CompraRepository compraRepository;

    @Test
    void listaSoloPendientesDelUsuarioEnriquece409YCancelaOProtegeSegunEstadoRealDeMercadoPago() throws Exception {
        String tag = String.valueOf(System.nanoTime() % 1_000_000L);
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenUsuarioA = registrarCliente("pa" + tag);
        String tokenUsuarioB = registrarCliente("pb" + tag);

        String orig = "PendOrig" + tag;
        String dest = "PendDest" + tag;
        String rutaId = crearRuta(tokenAdmin, orig, dest);
        try {
            String busId = crearBus(tokenAdmin, "5" + tag, "PP-" + tag, 16);
            String condId = crearConductor(tokenAdmin, "Diana", "Pendiente" + tag);
            LocalDate fecha = FechaColombia.hoy().plusDays(24);
            String viajeId = crearViaje(tokenAdmin, rutaId, fecha, "10:30", busId, condId);

            // =========================================================================
            // 1. Usuario A y Usuario B inician pagos PSE pendientes separados.
            //    GET /pagos/pendientes lista únicamente los del usuario autenticado.
            //    409 PAGO_PENDIENTE y GET /reservas/{id} incluyen detalles completos.
            // =========================================================================
            String reservaA1 = crearReserva(tokenUsuarioA, viajeId, List.of(1, 2));
            String codigoEsperadoA1 = "TR-" + String.format("%06d", Integer.parseInt(reservaA1));

            MvcResult pseA1Res = iniciarPagoPse(tokenUsuarioA, reservaA1, List.of(
                    Map.of("silla", 1, "nombre", "Pasajero A Uno", "documento", "1091000111"),
                    Map.of("silla", 2, "nombre", "Pasajero A Dos", "documento", "1091000222")
            ));
            JsonNode pseA1Json = objectMapper.readTree(pseA1Res.getResponse().getContentAsString());
            String pagoA1Id = pseA1Json.get("id").asText();
            String urlPasarelaA1 = pseA1Json.get("redirectUrl").asText();
            assertThat(urlPasarelaA1).startsWith("https://sandbox.mercadopago.com.co/checkout/v1/redirect?pref_id=");
            JsonNode prefA1Enviada = objectMapper.readTree(ULTIMO_BODY_PREFERENCIA.get());
            assertThat(prefA1Enviada.path("expires").asBoolean()).isTrue();
            assertThat(prefA1Enviada.path("expiration_date_to").asText()).isNotBlank();

            String reservaB1 = crearReserva(tokenUsuarioB, viajeId, List.of(3));
            MvcResult pseB1Res = iniciarPagoPse(tokenUsuarioB, reservaB1, List.of(
                    Map.of("silla", 3, "nombre", "Pasajero B Uno", "documento", "1092000111")
            ));
            String pagoB1Id = objectMapper.readTree(pseB1Res.getResponse().getContentAsString()).get("id").asText();

            // 409 PAGO_PENDIENTE al intentar cambiar sillas incluye detalles para retomar/cancelar
            mockMvc.perform(put("/reservas/{id}", reservaA1)
                            .header("Authorization", "Bearer " + tokenUsuarioA)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("sillas", List.of(1, 4)))))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("PAGO_PENDIENTE"))
                    .andExpect(jsonPath("$.detalles.codigoCompra").value(codigoEsperadoA1))
                    .andExpect(jsonPath("$.detalles.idPago").value(pagoA1Id))
                    .andExpect(jsonPath("$.detalles.metodo").value("PSE"))
                    .andExpect(jsonPath("$.detalles.urlPasarela").value(urlPasarelaA1))
                    .andExpect(jsonPath("$.detalles.expiraEn").isString())
                    .andExpect(jsonPath("$.detalles.total").value(80000));

            // Consultar reserva activa también expone los detalles del pago pendiente
            mockMvc.perform(get("/reservas/{id}", reservaA1)
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.detalles.codigoCompra").value(codigoEsperadoA1))
                    .andExpect(jsonPath("$.detalles.idPago").value(pagoA1Id))
                    .andExpect(jsonPath("$.detalles.urlPasarela").value(urlPasarelaA1));

            // GET /pagos/pendientes para Usuario A devuelve SOLO el pago de A (nunca el de B)
            MvcResult pendientesARes = mockMvc.perform(get("/pagos/pendientes")
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.length()").value(1))
                    .andExpect(jsonPath("$[0].idPago").value(pagoA1Id))
                    .andExpect(jsonPath("$[0].codigoCompra").value(codigoEsperadoA1))
                    .andExpect(jsonPath("$[0].idViaje").value(viajeId))
                    .andExpect(jsonPath("$[0].origen").value(orig))
                    .andExpect(jsonPath("$[0].destino").value(dest))
                    .andExpect(jsonPath("$[0].fechaSalida").isString())
                    .andExpect(jsonPath("$[0].sillas[0]").value(1))
                    .andExpect(jsonPath("$[0].sillas[1]").value(2))
                    .andExpect(jsonPath("$[0].total").value(80000))
                    .andExpect(jsonPath("$[0].metodo").value("PSE"))
                    .andExpect(jsonPath("$[0].estado").value("PENDIENTE"))
                    .andExpect(jsonPath("$[0].urlPasarela").value(urlPasarelaA1))
                    .andExpect(jsonPath("$[0].creadoEn").isString())
                    .andExpect(jsonPath("$[0].expiraEn").isString())
                    .andReturn();
            JsonNode pendientesAJson = objectMapper.readTree(pendientesARes.getResponse().getContentAsString());
            assertThat(pendientesAJson).hasSize(1);
            assertThat(pendientesAJson.findValuesAsText("idPago"))
                    .containsExactly(pagoA1Id)
                    .doesNotContain(pagoB1Id);

            // =========================================================================
            // 2. Rechazo 403 si otro usuario intenta cancelar un pago ajeno
            // =========================================================================
            mockMvc.perform(post("/pagos/{idPago}/cancelar-pendiente", pagoA1Id)
                            .header("Authorization", "Bearer " + tokenUsuarioB))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

            assertThat(pagoRepository.findById(Integer.valueOf(pagoA1Id)).orElseThrow().getEstado())
                    .isEqualTo(EstadoPago.PENDIENTE);

            // =========================================================================
            // 3. Si Mercado Pago reporta cobro activamente in_process -> 409 PAGO_EN_PROCESO_BANCARIO
            // =========================================================================
            String refPasarelaA1 = pagoRepository.findById(Integer.valueOf(pagoA1Id)).orElseThrow().getRefPasarela();
            ESTADO_POR_EXTERNAL_REF.put(refPasarelaA1, "in_process");

            mockMvc.perform(post("/pagos/{idPago}/cancelar-pendiente", pagoA1Id)
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("PAGO_EN_PROCESO_BANCARIO"));

            assertThat(pagoRepository.findById(Integer.valueOf(pagoA1Id)).orElseThrow().getEstado())
                    .isEqualTo(EstadoPago.PENDIENTE);

            // =========================================================================
            // 4. Cancelación segura cuando MP no tiene pago (results: []) -> libera sillas
            //    inmediatamente y permite volver a reservar las mismas sillas sin esperar TTL
            // =========================================================================
            ESTADO_POR_EXTERNAL_REF.remove(refPasarelaA1); // results: []

            mockMvc.perform(post("/pagos/{idPago}/cancelar-pendiente", pagoA1Id)
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.accion").value("CANCELADO"))
                    .andExpect(jsonPath("$.liberado").value(true))
                    .andExpect(jsonPath("$.mensaje").value(
                            "Intento de pago cancelado. Ya puedes elegir tus sillas nuevamente."));

            assertThat(pagoRepository.findById(Integer.valueOf(pagoA1Id)).orElseThrow().getEstado())
                    .isEqualTo(EstadoPago.RECHAZADO);
            assertThat(compraRepository.findById(Integer.valueOf(reservaA1)).orElseThrow().getEstado())
                    .isEqualTo(EstadoCompra.LIBERADA);
            assertThat(PREFS_EXPIRADAS).isNotEmpty();

            // GET /pagos/pendientes de A ahora queda vacío
            mockMvc.perform(get("/pagos/pendientes")
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.length()").value(0));

            // Las sillas 1 y 2 quedaron libres de inmediato: Usuario A puede volver a elegir la silla 1
            String reservaA2 = crearReserva(tokenUsuarioA, viajeId, List.of(1));
            assertThat(reservaA2).isNotEqualTo(reservaA1);

            // =========================================================================
            // 5. Protección crítica cuando MP responde approved -> NO cancela, emite
            //    tiquetes normalmente y retorna 200 OK con accion = APROBADO
            // =========================================================================
            MvcResult pseA2Res = iniciarPagoPse(tokenUsuarioA, reservaA2, List.of(
                    Map.of("silla", 1, "nombre", "Pasajero Aprobado", "documento", "1091999888")
            ));
            String pagoA2Id = objectMapper.readTree(pseA2Res.getResponse().getContentAsString()).get("id").asText();
            String refPasarelaA2 = pagoRepository.findById(Integer.valueOf(pagoA2Id)).orElseThrow().getRefPasarela();
            String codigoEsperadoA2 = "TR-" + String.format("%06d", Integer.parseInt(reservaA2));

            // El usuario ya pagó en PSE y Mercado Pago confirma approved antes de pulsar cancelar
            ESTADO_POR_EXTERNAL_REF.put(refPasarelaA2, "approved");

            mockMvc.perform(post("/pagos/{idPago}/cancelar-pendiente", pagoA2Id)
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.accion").value("APROBADO"))
                    .andExpect(jsonPath("$.codigoCompra").value(codigoEsperadoA2))
                    .andExpect(jsonPath("$.mensaje").value(
                            "¡Tu pago ya fue aprobado! Tus tiquetes están listos."));

            assertThat(pagoRepository.findById(Integer.valueOf(pagoA2Id)).orElseThrow().getEstado())
                    .isEqualTo(EstadoPago.APROBADO);
            assertThat(compraRepository.findById(Integer.valueOf(reservaA2)).orElseThrow().getEstado())
                    .isEqualTo(EstadoCompra.CONFIRMADA);

            // Los tiquetes fueron emitidos y aparecen en GET /compras/{codigoCompra}
            mockMvc.perform(get("/compras/{id}", codigoEsperadoA2)
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(codigoEsperadoA2))
                    .andExpect(jsonPath("$.estado").value("activa"))
                    .andExpect(jsonPath("$.tiquetes.length()").value(1))
                    .andExpect(jsonPath("$.tiquetes[0].silla").value(1));

            // Limpiar el pago pendiente de B
            mockMvc.perform(post("/pagos/{idPago}/cancelar-pendiente", pagoB1Id)
                            .header("Authorization", "Bearer " + tokenUsuarioB))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.accion").value("CANCELADO"));

            // Consultar por external_reference devuelve el pago RECHAZADO al dueño y 404 a otro usuario,
            // y nunca lo expone en GET /pagos/pendientes.
            mockMvc.perform(get("/pagos/{id}", refPasarelaA1)
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(pagoA1Id))
                    .andExpect(jsonPath("$.estado").value("rechazado"));

            mockMvc.perform(get("/pagos/{id}", refPasarelaA1)
                            .header("Authorization", "Bearer " + tokenUsuarioB))
                    .andExpect(status().isNotFound());

            mockMvc.perform(get("/pagos/pendientes")
                            .header("Authorization", "Bearer " + tokenUsuarioA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.length()").value(0));
        } finally {
            mockMvc.perform(put("/admin/rutas/{id}", rutaId)
                    .header("Authorization", "Bearer " + tokenAdmin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json(Map.of(
                            "origen", orig,
                            "destino", dest,
                            "duracionMin", 120,
                            "precio", 40000,
                            "activa", false
                    ))));
        }
    }

    private static void manejarPreferencia(HttpExchange ex) throws IOException {
        String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        String path = ex.getRequestURI().getPath();
        if ("PUT".equals(ex.getRequestMethod()) && path.startsWith("/checkout/preferences/")) {
            String prefId = path.substring("/checkout/preferences/".length());
            PREFS_EXPIRADAS.add(prefId);
            responderJson(ex, 200, "{\"id\":\"%s\"}".formatted(prefId));
            return;
        }
        ULTIMO_BODY_PREFERENCIA.set(body);
        int n = PREF_SEQ.getAndIncrement();
        String prefId = "pref-test-" + n;
        responderJson(ex, 201, """
                {
                  "id": "%s",
                  "init_point": "https://www.mercadopago.com.co/checkout/v1/redirect?pref_id=%s",
                  "sandbox_init_point": "https://sandbox.mercadopago.com.co/checkout/v1/redirect?pref_id=%s"
                }
                """.formatted(prefId, prefId, prefId));
    }

    private static void manejarBusquedaPagos(HttpExchange ex) throws IOException {
        String rawQuery = ex.getRequestURI().getRawQuery();
        String externalRef = extraerParametro(rawQuery, "external_reference");
        String estado = externalRef != null ? ESTADO_POR_EXTERNAL_REF.get(externalRef) : null;

        if (estado == null) {
            responderJson(ex, 200, "{\"results\":[]}");
            return;
        }
        if ("http_500".equals(estado)) {
            responderJson(ex, 500, "{\"message\":\"internal_error\"}");
            return;
        }
        String detail = "approved".equals(estado) ? "accredited" : "pending_waiting_transfer";
        responderJson(ex, 200, """
                {"results":[{"id":99887766,"status":"%s","status_detail":"%s"}]}
                """.formatted(estado, detail));
    }

    private static String extraerParametro(String rawQuery, String clave) {
        if (rawQuery == null) {
            return null;
        }
        for (String par : rawQuery.split("&")) {
            int idx = par.indexOf('=');
            if (idx > 0 && clave.equals(par.substring(0, idx))) {
                return URLDecoder.decode(par.substring(idx + 1), StandardCharsets.UTF_8);
            }
        }
        return null;
    }

    private static void responderJson(HttpExchange ex, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = ex.getResponseBody()) {
            out.write(bytes);
        }
    }

    private MvcResult iniciarPagoPse(
            String token,
            String reservaId,
            List<Map<String, Object>> pasajeros
    ) throws Exception {
        return mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", reservaId,
                                "pasajeros", pasajeros,
                                "metodo", "pse"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.estado").value("pendiente"))
                .andReturn();
    }

    private String login(String correo, String contrasena) throws Exception {
        MvcResult res = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("correo", correo, "contrasena", contrasena))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private String registrarCliente(String tag) throws Exception {
        String soloDigitos = tag.replaceAll("\\D", "");
        String prefijoDoc = tag.startsWith("pa") ? "81" : "82";
        MvcResult res = mockMvc.perform(post("/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "nombres", "Cliente",
                                "apellidos", "Pendiente",
                                "tipoDocumento", "CC",
                                "numeroDocumento", prefijoDoc + soloDigitos,
                                "correo", "pend." + tag + "@kamino.test",
                                "celular", "3105559876",
                                "contrasena", "ClaveSegura1",
                                "aceptaTerminos", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private String crearRuta(String tokenAdmin, String origen, String destino) throws Exception {
        MvcResult res = mockMvc.perform(post("/admin/rutas")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "origen", origen,
                                "destino", destino,
                                "duracionMin", 120,
                                "precio", 40000,
                                "activa", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    private String crearBus(String tokenAdmin, String numero, String placa, int capacidad) throws Exception {
        MvcResult res = mockMvc.perform(post("/admin/buses")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("numero", numero, "placa", placa, "capacidad", capacidad))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    private String crearConductor(String tokenAdmin, String nombres, String apellidos) throws Exception {
        MvcResult res = mockMvc.perform(post("/admin/conductores")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("nombres", nombres, "apellidos", apellidos, "licencia", "C2"))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    private String crearViaje(
            String tokenAdmin, String rutaId, LocalDate fecha, String hora, String busId, String condId
    ) throws Exception {
        MvcResult res = mockMvc.perform(post("/admin/viajes")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "rutaId", rutaId,
                                "fecha", fecha.toString(),
                                "hora", hora,
                                "busId", busId,
                                "conductorId", condId
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    private String crearReserva(String token, String viajeId, List<Integer> sillas) throws Exception {
        MvcResult res = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viajeId, "sillas", sillas))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    private String json(Object obj) throws Exception {
        return objectMapper.writeValueAsString(obj);
    }
}
