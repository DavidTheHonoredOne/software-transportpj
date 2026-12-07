package com.transporte;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.FechaColombia;
import com.transporte.common.idempotency.IdempotencyCleanupScheduler;
import com.transporte.common.idempotency.IdempotencyFilter;
import com.transporte.common.idempotency.IdempotencyService;
import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.Silla;
import com.transporte.logistica.domain.Viaje;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.logistica.repository.ViajeRepository;
import com.transporte.reservas.service.ExpiracionReservasService;
import com.transporte.usuarios.domain.RolUsuario;
import com.transporte.usuarios.domain.TokenRecuperacion;
import com.transporte.usuarios.repository.TokenRecuperacionRepository;
import com.transporte.usuarios.security.UsuarioAutenticado;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.servlet.FilterChain;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@AutoConfigureMockMvc
class HardeningQaSecurityTest {

    private static final Pattern BCRYPT_PATTERN = Pattern.compile("^\\$2[aby]\\$\\d{2}\\$.{53}$");
    private static final Pattern ISO_BOGOTA_PATTERN =
            Pattern.compile("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}-05:00$");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private TokenRecuperacionRepository tokenRecuperacionRepository;

    @Autowired
    private ViajeRepository viajeRepository;

    @Autowired
    private SillaRepository sillaRepository;

    @Autowired
    private ExpiracionReservasService expiracionReservasService;

    @Autowired
    private IdempotencyCleanupScheduler idempotencyCleanupScheduler;

    @Autowired
    private IdempotencyFilter idempotencyFilter;

    @Autowired
    private IdempotencyService idempotencyService;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @PersistenceContext
    private EntityManager entityManager;

    @Value("${app.jwt.secret}")
    private String jwtSecret;

    // ========================================================================
    // 1. Valores frontera y entradas maliciosas de usuario final
    // ========================================================================

    @Test
    void rechazaValoresFronteraYEntradasMaliciosasCon400Nunca500() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenCliente = login("cliente@kamino.test", "Cliente123");
        String digitos500 = "9".repeat(500);
        String texto5000 = "A".repeat(5000);
        String xss = "<script>alert(1)</script>";
        String emojis = "Viajero 🚀🔥";
        String tag = tagCorto();

        // Registro: 500 dígitos en documento y celular, 5000 chars en nombres/correo, solo espacios, XSS, emojis
        assertBadRequestSinFugas(mockMvc.perform(post("/auth/registro")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(registroValido(tag, Map.of("numeroDocumento", digitos500))))));

        assertBadRequestSinFugas(mockMvc.perform(post("/auth/registro")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(registroValido(tag, Map.of("celular", digitos500))))));

        assertBadRequestSinFugas(mockMvc.perform(post("/auth/registro")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(registroValido(tag, Map.of("nombres", texto5000))))));

        assertBadRequestSinFugas(mockMvc.perform(post("/auth/registro")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(registroValido(tag, Map.of("correo", texto5000 + "@kamino.test"))))));

        assertBadRequestSinFugas(mockMvc.perform(post("/auth/registro")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(registroValido(tag, Map.of("nombres", "   ", "apellidos", "   "))))));

        assertBadRequestSinFugas(mockMvc.perform(post("/auth/registro")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(registroValido(tag, Map.of("nombres", xss))))));

        assertBadRequestSinFugas(mockMvc.perform(post("/auth/registro")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(registroValido(tag, Map.of("nombres", emojis))))));

        // Reservas: arreglos inválidos ([], >5, duplicados, [0], [-5], [999])
        ViajeAislado viaje = crearViajeAislado(tokenAdmin, 20, FechaColombia.hoy().plusDays(35), "08:00");

        for (List<Integer> sillasInvalidas : List.<List<Integer>>of(
                List.of(),
                List.of(1, 2, 3, 4, 5, 6),
                List.of(1, 1),
                List.of(0),
                List.of(-5),
                List.of(999)
        )) {
            assertBadRequestSinFugas(mockMvc.perform(post("/reservas")
                    .header("Authorization", "Bearer " + tokenCliente)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json(Map.of("viajeId", viaje.viajeId(), "sillas", sillasInvalidas)))));
        }

        // Admin rutas: origen == destino, precio <= 0, duracionMin <= 0, 5000 chars, XSS, emojis, solo espacios
        for (Map<String, Object> rutaInvalida : List.<Map<String, Object>>of(
                Map.of("origen", "Pamplona", "destino", "Pamplona", "duracionMin", 120, "precio", 35000, "activa", true),
                Map.of("origen", "CiudadA", "destino", "CiudadB", "duracionMin", 120, "precio", 0, "activa", true),
                Map.of("origen", "CiudadA", "destino", "CiudadB", "duracionMin", 120, "precio", -1000, "activa", true),
                Map.of("origen", "CiudadA", "destino", "CiudadB", "duracionMin", 0, "precio", 35000, "activa", true),
                Map.of("origen", "CiudadA", "destino", "CiudadB", "duracionMin", -30, "precio", 35000, "activa", true),
                Map.of("origen", texto5000, "destino", "CiudadB", "duracionMin", 120, "precio", 35000, "activa", true),
                Map.of("origen", xss, "destino", "CiudadB", "duracionMin", 120, "precio", 35000, "activa", true),
                Map.of("origen", emojis, "destino", "CiudadB", "duracionMin", 120, "precio", 35000, "activa", true),
                Map.of("origen", "   ", "destino", "   ", "duracionMin", 120, "precio", 35000, "activa", true)
        )) {
            assertBadRequestSinFugas(mockMvc.perform(post("/admin/rutas")
                    .header("Authorization", "Bearer " + tokenAdmin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json(rutaInvalida))));
        }

        // Admin buses: 500 dígitos en número/placa, capacidad <= 0 o > 100, XSS
        for (Map<String, Object> busInvalido : List.<Map<String, Object>>of(
                Map.of("numero", digitos500, "placa", "ABC-123", "capacidad", 40),
                Map.of("numero", "501", "placa", digitos500, "capacidad", 40),
                Map.of("numero", "502", "placa", "ABC-124", "capacidad", 0),
                Map.of("numero", "503", "placa", "ABC-125", "capacidad", -10),
                Map.of("numero", "504", "placa", "ABC-126", "capacidad", 9999),
                Map.of("numero", xss, "placa", "ABC-127", "capacidad", 40)
        )) {
            assertBadRequestSinFugas(mockMvc.perform(post("/admin/buses")
                    .header("Authorization", "Bearer " + tokenAdmin)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(json(busInvalido))));
        }

        // Admin viajes: fecha imposible (2026-02-31) y fecha pasada
        assertBadRequestSinFugas(mockMvc.perform(post("/admin/viajes")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of(
                        "rutaId", viaje.rutaId(),
                        "fecha", "2026-02-31",
                        "hora", "10:00",
                        "busId", viaje.busId(),
                        "conductorId", viaje.conductorId()
                )))));

        assertBadRequestSinFugas(mockMvc.perform(post("/admin/viajes")
                .header("Authorization", "Bearer " + tokenAdmin)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of(
                        "rutaId", viaje.rutaId(),
                        "fecha", "2020-01-15",
                        "hora", "10:00",
                        "busId", viaje.busId(),
                        "conductorId", viaje.conductorId()
                )))));

        // Consulta pública con fecha imposible -> 400 DATOS_INVALIDOS
        assertBadRequestSinFugas(mockMvc.perform(get("/viajes")
                .param("origen", "Pamplona")
                .param("destino", "Cúcuta")
                .param("fecha", "2026-02-31")));
    }

    // ========================================================================
    // 2. Contratos JSON-to-JSON, JSON roto, Mass Assignment, Cero fugas, Swagger y Regla documento repetido
    // ========================================================================

    @Test
    void validaContratosJsonEstrictosCeroFugasMassAssignmentYOpenApi() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tag = tagCorto();

        // Mass Assignment: enviar "rol": "ADMIN" en POST /auth/registro -> debe quedar "cliente"
        Map<String, Object> payloadMassAssignment = new LinkedHashMap<>(registroValido(tag, Map.of()));
        payloadMassAssignment.put("rol", "ADMIN");
        payloadMassAssignment.put("esAdmin", true);

        MvcResult regRes = mockMvc.perform(post("/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(payloadMassAssignment)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isString())
                .andExpect(jsonPath("$.usuario.id").isString())
                .andExpect(jsonPath("$.usuario.rol").value("cliente"))
                .andReturn();
        String bodyReg = regRes.getResponse().getContentAsString();
        assertSinFugas(bodyReg);
        String tokenNuevo = objectMapper.readTree(bodyReg).get("token").asText();

        mockMvc.perform(get("/admin/rutas")
                        .header("Authorization", "Bearer " + tokenNuevo))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        // JSON sintácticamente roto, body vacío y tipos invertidos -> 400 DATOS_INVALIDOS
        assertBadRequestSinFugas(mockMvc.perform(post("/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{correo:")));

        assertBadRequestSinFugas(mockMvc.perform(post("/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("")));

        assertBadRequestSinFugas(mockMvc.perform(post("/reservas")
                .header("Authorization", "Bearer " + tokenNuevo)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"viajeId\":\"1\",\"sillas\":\"1,2\"}")));

        // Contratos JSON-to-JSON en endpoints reales
        MvcResult loginRes = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("correo", "cliente@kamino.test", "contrasena", "Cliente123"))))
                .andExpect(status().isOk())
                .andReturn();
        assertSinFugas(loginRes.getResponse().getContentAsString());
        JsonNode loginJson = objectMapper.readTree(loginRes.getResponse().getContentAsString());
        assertThat(loginJson.get("token").isTextual()).isTrue();
        assertThat(loginJson.get("usuario").get("id").isTextual()).isTrue();
        assertThat(loginJson.get("usuario").get("rol").asText()).isIn("cliente", "admin");

        MvcResult yoRes = mockMvc.perform(get("/auth/yo")
                        .header("Authorization", "Bearer " + tokenNuevo))
                .andExpect(status().isOk())
                .andReturn();
        assertSinFugas(yoRes.getResponse().getContentAsString());
        JsonNode yoJson = objectMapper.readTree(yoRes.getResponse().getContentAsString());
        assertThat(yoJson.get("id").isTextual()).isTrue();
        assertThat(yoJson.get("rol").asText()).isEqualTo("cliente");

        MvcResult rutasRes = mockMvc.perform(get("/rutas"))
                .andExpect(status().isOk())
                .andReturn();
        assertSinFugas(rutasRes.getResponse().getContentAsString());
        JsonNode ruta0 = objectMapper.readTree(rutasRes.getResponse().getContentAsString()).get(0);
        assertThat(ruta0.get("id").isTextual()).isTrue();
        assertThat(ruta0.get("duracionMin").isIntegralNumber()).isTrue();
        assertThat(ruta0.get("precio").isIntegralNumber()).isTrue();
        assertThat(ruta0.get("activa").isBoolean()).isTrue();

        LocalDate fechaViaje = FechaColombia.hoy().plusDays(36);
        ViajeAislado viaje = crearViajeAislado(tokenAdmin, 16, fechaViaje, "09:15");

        MvcResult viajesRes = mockMvc.perform(get("/viajes")
                        .param("origen", viaje.origen())
                        .param("destino", viaje.destino())
                        .param("fecha", fechaViaje.toString()))
                .andExpect(status().isOk())
                .andReturn();
        assertSinFugas(viajesRes.getResponse().getContentAsString());
        JsonNode viajeNode = objectMapper.readTree(viajesRes.getResponse().getContentAsString()).get(0);
        assertThat(viajeNode.get("id").isTextual()).isTrue();
        assertThat(viajeNode.get("rutaId").isTextual()).isTrue();
        assertThat(viajeNode.get("salida").asText()).matches(ISO_BOGOTA_PATTERN);
        assertThat(viajeNode.get("llegada").asText()).matches(ISO_BOGOTA_PATTERN);
        assertThat(viajeNode.get("precio").isIntegralNumber()).isTrue();
        assertThat(viajeNode.get("sillasLibres").isIntegralNumber()).isTrue();

        // Reserva + Pago (también verifica regla de documento repetido entre 2 pasajeros del mismo viaje:
        // permitido por docs/api.md y V1__init_schema.sql, genera 2 tiquetes/QR distintos y descuenta 2 sillas)
        MvcResult reservaRes = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenNuevo)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(1, 2)))))
                .andExpect(status().isCreated())
                .andReturn();
        assertSinFugas(reservaRes.getResponse().getContentAsString());
        JsonNode reservaNode = objectMapper.readTree(reservaRes.getResponse().getContentAsString());
        assertThat(reservaNode.get("id").isTextual()).isTrue();
        assertThat(reservaNode.get("viajeId").isTextual()).isTrue();
        assertThat(reservaNode.get("creadaEn").asText()).matches(ISO_BOGOTA_PATTERN);
        assertThat(reservaNode.get("expiraEn").asText()).matches(ISO_BOGOTA_PATTERN);
        assertThat(reservaNode.get("estado").asText()).isEqualTo("activa");

        String docCompartido = "1098765432";
        MvcResult pagoRes = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenNuevo)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", reservaNode.get("id").asText(),
                                "pasajeros", List.of(
                                        Map.of("silla", 1, "nombre", "Adulto Titular", "documento", docCompartido),
                                        Map.of("silla", 2, "nombre", "Menor Acompanante", "documento", docCompartido)
                                ),
                                "metodo", "tarjeta",
                                "tarjeta", tarjetaAprobada()
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        assertSinFugas(pagoRes.getResponse().getContentAsString());
        JsonNode pagoNode = objectMapper.readTree(pagoRes.getResponse().getContentAsString());
        assertThat(pagoNode.get("id").isTextual()).isTrue();
        assertThat(pagoNode.get("estado").asText()).isEqualTo("aprobado");
        String compraId = pagoNode.get("compraId").asText();
        assertThat(compraId).matches("^TR-\\d{6}$");

        MvcResult comprasRes = mockMvc.perform(get("/compras")
                        .param("filtro", "proximos")
                        .header("Authorization", "Bearer " + tokenNuevo))
                .andExpect(status().isOk())
                .andReturn();
        assertSinFugas(comprasRes.getResponse().getContentAsString());
        JsonNode compraNode = objectMapper.readTree(comprasRes.getResponse().getContentAsString()).get(0);
        assertThat(compraNode.get("id").asText()).isEqualTo(compraId);
        assertThat(compraNode.get("total").isIntegralNumber()).isTrue();
        assertThat(compraNode.get("metodoPago").asText()).isIn("tarjeta", "pse");
        assertThat(compraNode.get("estado").asText()).isIn("activa", "cancelada");
        assertThat(compraNode.get("creadaEn").asText()).matches(ISO_BOGOTA_PATTERN);
        assertThat(compraNode.get("tiquetes")).hasSize(2);
        assertThat(compraNode.get("tiquetes").get(0).get("codigo").asText())
                .isNotEqualTo(compraNode.get("tiquetes").get(1).get("codigo").asText());

        // Admin contratos JSON
        for (String adminUrl : List.of("/admin/rutas", "/admin/buses", "/admin/conductores")) {
            MvcResult res = mockMvc.perform(get(adminUrl)
                            .header("Authorization", "Bearer " + tokenAdmin))
                    .andExpect(status().isOk())
                    .andReturn();
            assertSinFugas(res.getResponse().getContentAsString());
            JsonNode primero = objectMapper.readTree(res.getResponse().getContentAsString()).get(0);
            assertThat(primero.get("id").isTextual()).isTrue();
            if ("/admin/buses".equals(adminUrl)) {
                assertThat(primero.get("estado").asText()).isIn("disponible", "en_viaje", "mantenimiento");
            }
            if ("/admin/conductores".equals(adminUrl)) {
                assertThat(primero.get("estado").asText()).isIn("disponible", "en_viaje");
            }
        }

        MvcResult adminViajesRes = mockMvc.perform(get("/admin/viajes")
                        .param("fecha", fechaViaje.toString())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andReturn();
        assertSinFugas(adminViajesRes.getResponse().getContentAsString());
        JsonNode vAdmin = objectMapper.readTree(adminViajesRes.getResponse().getContentAsString()).get(0);
        assertThat(vAdmin.get("id").isTextual()).isTrue();
        assertThat(vAdmin.get("busId").isTextual()).isTrue();
        assertThat(vAdmin.get("conductorId").isTextual()).isTrue();
        assertThat(vAdmin.get("salida").asText()).matches(ISO_BOGOTA_PATTERN);

        // OpenAPI / Swagger público
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.title").value("Kamino API — Transporte Intermunicipal"))
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"));

        mockMvc.perform(get("/swagger-ui/index.html"))
                .andExpect(status().isOk());
    }

    // ========================================================================
    // 3. BCrypt real en PostgreSQL, Matriz IDOR, Ataques JWT/Roles y Blindaje Google dev
    // ========================================================================

    @Test
    void verificaBcryptRealEnPostgresqlSalUnicaYRestablecimiento() throws Exception {
        String claveComun = "Segura2026A";
        String tag1 = tagCorto();
        String tag2 = tagCorto();
        String correo1 = "hash1." + tag1 + "@kamino.test";
        String correo2 = "hash2." + tag2 + "@kamino.test";

        mockMvc.perform(post("/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(registroValido(tag1, Map.of("correo", correo1, "contrasena", claveComun)))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(registroValido(tag2, Map.of("correo", correo2, "contrasena", claveComun)))))
                .andExpect(status().isCreated());

        String hash1 = jdbcTemplate.queryForObject(
                "SELECT contrasena_hash FROM usuario WHERE correo = ?", String.class, correo1);
        String hash2 = jdbcTemplate.queryForObject(
                "SELECT contrasena_hash FROM usuario WHERE correo = ?", String.class, correo2);

        assertThat(hash1)
                .isNotNull()
                .isNotEqualTo(claveComun)
                .hasSize(60)
                .matches(BCRYPT_PATTERN);
        assertThat(hash2)
                .isNotNull()
                .isNotEqualTo(claveComun)
                .hasSize(60)
                .matches(BCRYPT_PATTERN);
        // Misma contraseña -> hashes distintos (sal única BCrypt)
        assertThat(hash1).isNotEqualTo(hash2);

        // Verificar que POST /auth/restablecer también persiste un nuevo BCrypt real
        Set<Integer> idsAntes = tokenRecuperacionRepository.findAll().stream()
                .map(TokenRecuperacion::getIdToken)
                .collect(Collectors.toSet());

        mockMvc.perform(post("/auth/recuperar")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("correo", correo1))))
                .andExpect(status().isAccepted());

        String tokenRec = tokenRecuperacionRepository.findAll().stream()
                .filter(t -> !idsAntes.contains(t.getIdToken()) && Boolean.FALSE.equals(t.getUsado()))
                .findFirst()
                .orElseThrow()
                .getToken();

        String nuevaClave = "NuevaClave2026B";
        mockMvc.perform(post("/auth/restablecer")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("token", tokenRec, "contrasena", nuevaClave))))
                .andExpect(status().isOk());

        String hashActualizado = jdbcTemplate.queryForObject(
                "SELECT contrasena_hash FROM usuario WHERE correo = ?", String.class, correo1);
        assertThat(hashActualizado)
                .isNotNull()
                .isNotEqualTo(nuevaClave)
                .isNotEqualTo(hash1)
                .hasSize(60)
                .matches(BCRYPT_PATTERN);
    }

    @Test
    void matrizIdorAtaquesJwtRolesYBlindajeGoogleAdmin() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenUserA = registrarUsuario("idorA");
        String tokenUserB = registrarUsuario("idorB");

        ViajeAislado viaje = crearViajeAislado(tokenAdmin, 16, FechaColombia.hoy().plusDays(37), "10:00");

        // Usuario A crea reserva 1 (se mantiene activa para probar IDOR sobre reservas)
        MvcResult resActiva = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUserA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(1)))))
                .andExpect(status().isCreated())
                .andReturn();
        String reservaActivaId = objectMapper.readTree(resActiva.getResponse().getContentAsString()).get("id").asText();

        // Usuario B intenta GET / PUT / DELETE sobre la reserva de A -> 403 SIN_PERMISO
        mockMvc.perform(get("/reservas/{id}", reservaActivaId)
                        .header("Authorization", "Bearer " + tokenUserB))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        mockMvc.perform(put("/reservas/{id}", reservaActivaId)
                        .header("Authorization", "Bearer " + tokenUserB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("sillas", List.of(2)))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        mockMvc.perform(delete("/reservas/{id}", reservaActivaId)
                        .header("Authorization", "Bearer " + tokenUserB))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        // Confirmar que la reserva de A sigue intacta y paga para probar IDOR sobre compras y pagos
        MvcResult pagoRes = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenUserA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", reservaActivaId,
                                "pasajeros", List.of(Map.of("silla", 1, "nombre", "Usuario A", "documento", "1091110001")),
                                "metodo", "tarjeta",
                                "tarjeta", tarjetaAprobada()
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.estado").value("aprobado"))
                .andReturn();
        JsonNode pagoJson = objectMapper.readTree(pagoRes.getResponse().getContentAsString());
        String pagoId = pagoJson.get("id").asText();
        String compraId = pagoJson.get("compraId").asText();

        // Usuario B intenta GET compra, GET reembolso, POST cancelar -> 403 SIN_PERMISO; GET pago -> 404
        mockMvc.perform(get("/compras/{id}", compraId)
                        .header("Authorization", "Bearer " + tokenUserB))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        mockMvc.perform(get("/compras/{id}/reembolso", compraId)
                        .header("Authorization", "Bearer " + tokenUserB))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        mockMvc.perform(post("/compras/{id}/cancelar", compraId)
                        .header("Authorization", "Bearer " + tokenUserB))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        mockMvc.perform(get("/pagos/{id}", pagoId)
                        .header("Authorization", "Bearer " + tokenUserB))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("NO_ENCONTRADO"));

        // La compra de A debe continuar activa tras los intentos de B
        mockMvc.perform(get("/compras/{id}", compraId)
                        .header("Authorization", "Bearer " + tokenUserA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("activa"));

        // Ataques JWT: expirado, firma alterada en 1 carácter, alg:none, Bearer vacío, header malformado
        String jwtExpirado = generarJwtExpirado();
        String jwtAlterado = alterarUltimoCaracter(tokenUserA);
        String jwtAlgNone = construirJwtSinFirma("{\"alg\":\"none\",\"typ\":\"JWT\"}",
                "{\"sub\":\"1\",\"correo\":\"admin@kamino.test\",\"rol\":\"ADMIN\"}", "");

        for (String headerAuth : List.of(
                "Bearer " + jwtExpirado,
                "Bearer " + jwtAlterado,
                "Bearer " + jwtAlgNone,
                "Bearer ",
                "Basic dXNlcjpwYXNz",
                "Bearer token-malformado"
        )) {
            mockMvc.perform(get("/auth/yo")
                            .header("Authorization", headerAuth))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("NO_AUTENTICADO"));
        }

        // Rol CLIENTE contra TODOS los endpoints /admin/** -> 403 SIN_PERMISO
        mockMvc.perform(get("/admin/rutas").header("Authorization", "Bearer " + tokenUserA))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));
        mockMvc.perform(post("/admin/rutas").header("Authorization", "Bearer " + tokenUserA)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));
        mockMvc.perform(put("/admin/rutas/1").header("Authorization", "Bearer " + tokenUserA)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));
        mockMvc.perform(get("/admin/buses").header("Authorization", "Bearer " + tokenUserA))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));
        mockMvc.perform(post("/admin/buses").header("Authorization", "Bearer " + tokenUserA)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));
        mockMvc.perform(get("/admin/conductores").header("Authorization", "Bearer " + tokenUserA))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));
        mockMvc.perform(post("/admin/conductores").header("Authorization", "Bearer " + tokenUserA)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));
        mockMvc.perform(get("/admin/viajes").header("Authorization", "Bearer " + tokenUserA))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));
        mockMvc.perform(post("/admin/viajes").header("Authorization", "Bearer " + tokenUserA)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        // Blindaje PR #4: JWT sin firma con admin@kamino.test (y con espacios/mayúsculas) en POST /auth/google -> 401
        String googleJwtAdmin = construirJwtSinFirma(
                "{\"alg\":\"none\",\"typ\":\"JWT\"}",
                "{\"email\":\"admin@kamino.test\",\"given_name\":\"Ana\",\"family_name\":\"Diaz\"}",
                "fake-sig"
        );
        String googleJwtAdminMayus = construirJwtSinFirma(
                "{\"alg\":\"none\",\"typ\":\"JWT\"}",
                "{\"email\":\"  ADMIN@KAMINO.TEST  \",\"given_name\":\"Ana\",\"family_name\":\"Diaz\"}",
                "fake-sig"
        );
        String googleJwtSinFirmaVacia = construirJwtSinFirma(
                "{\"alg\":\"none\",\"typ\":\"JWT\"}",
                "{\"email\":\"admin@kamino.test\"}",
                ""
        );

        for (String cred : List.of(googleJwtAdmin, googleJwtAdminMayus, googleJwtSinFirmaVacia)) {
            mockMvc.perform(post("/auth/google")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("credencial", cred))))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.codigo").value("CREDENCIALES_INVALIDAS"));
        }
    }

    // ========================================================================
    // 4. Idempotencia (Idempotency-Key) y Concurrencia Multihilo Real
    // ========================================================================

    @Test
    void idempotencyKeyProtegeReservasPagosYCancelacionesContraReintentosYConflictos() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenUser = registrarUsuario("idemp");
        ViajeAislado viaje = crearViajeAislado(tokenAdmin, 16, FechaColombia.hoy().plusDays(38), "11:00");

        // 1. POST /reservas con Idempotency-Key
        String keyReserva = "res-" + UUID.randomUUID();
        String bodyReserva = json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(1)));

        MvcResult r1 = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyReserva)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyReserva))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist("Idempotency-Replayed"))
                .andReturn();
        String reservaId = objectMapper.readTree(r1.getResponse().getContentAsString()).get("id").asText();

        Integer comprasDespuesR1 = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM compra WHERE id_viaje = ?", Integer.class, Integer.valueOf(viaje.viajeId()));

        // Reintento idéntico -> replay exacto sin duplicar fila en BD
        MvcResult r2 = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyReserva)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyReserva))
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotency-Replayed", "true"))
                .andExpect(jsonPath("$.id").value(reservaId))
                .andReturn();
        assertThat(r2.getResponse().getContentAsString()).isEqualTo(r1.getResponse().getContentAsString());

        Integer comprasDespuesR2 = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM compra WHERE id_viaje = ?", Integer.class, Integer.valueOf(viaje.viajeId()));
        assertThat(comprasDespuesR2).isEqualTo(comprasDespuesR1);

        // Misma llave con cuerpo diferente -> 409 IDEMPOTENCIA_CONFLICTO
        mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyReserva)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(2)))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("IDEMPOTENCIA_CONFLICTO"));

        // 2. POST /pagos con Idempotency-Key (sin tocar el paquete pagos/**)
        String keyPago = "pag-" + UUID.randomUUID();
        String bodyPago = json(Map.of(
                "reservaId", reservaId,
                "pasajeros", List.of(Map.of("silla", 1, "nombre", "Pasajero Idemp", "documento", "1098001122")),
                "metodo", "tarjeta",
                "tarjeta", tarjetaAprobada()
        ));

        MvcResult p1 = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyPago)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyPago))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist("Idempotency-Replayed"))
                .andExpect(jsonPath("$.estado").value("aprobado"))
                .andReturn();
        JsonNode p1Json = objectMapper.readTree(p1.getResponse().getContentAsString());
        String pagoId = p1Json.get("id").asText();
        String compraId = p1Json.get("compraId").asText();

        MvcResult p2 = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyPago)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyPago))
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotency-Replayed", "true"))
                .andExpect(jsonPath("$.id").value(pagoId))
                .andExpect(jsonPath("$.compraId").value(compraId))
                .andReturn();
        assertThat(p2.getResponse().getContentAsString()).isEqualTo(p1.getResponse().getContentAsString());

        Integer cobrosEnBd = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pago WHERE id_compra = ? AND tipo = 'COBRO'",
                Integer.class, Integer.valueOf(reservaId));
        assertThat(cobrosEnBd).isEqualTo(1);

        // Misma llave de pago con distinto cuerpo -> 409 IDEMPOTENCIA_CONFLICTO
        mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyPago)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", reservaId,
                                "pasajeros", List.of(Map.of("silla", 1, "nombre", "Otro Nombre", "documento", "1098001122")),
                                "metodo", "tarjeta",
                                "tarjeta", tarjetaAprobada()
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("IDEMPOTENCIA_CONFLICTO"));

        // 3. POST /compras/:id/cancelar con Idempotency-Key
        String keyCancel = "can-" + UUID.randomUUID();
        MvcResult c1 = mockMvc.perform(post("/compras/{id}/cancelar", compraId)
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyCancel))
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist("Idempotency-Replayed"))
                .andExpect(jsonPath("$.estado").value("cancelada"))
                .andReturn();

        MvcResult c2 = mockMvc.perform(post("/compras/{id}/cancelar", compraId)
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyCancel))
                .andExpect(status().isOk())
                .andExpect(header().string("Idempotency-Replayed", "true"))
                .andExpect(jsonPath("$.estado").value("cancelada"))
                .andReturn();
        assertThat(c2.getResponse().getContentAsString()).isEqualTo(c1.getResponse().getContentAsString());

        Integer reembolsosEnBd = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pago WHERE id_compra = ? AND tipo = 'REEMBOLSO'",
                Integer.class, Integer.valueOf(reservaId));
        assertThat(reembolsosEnBd).isEqualTo(1);

        mockMvc.perform(post("/compras/{id}/cancelar", compraId)
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyCancel)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"motivo\":\"distinto\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("IDEMPOTENCIA_CONFLICTO"));
    }

    @Test
    void concurrenciaMultihiloRealEnReservaDeSillaYCancelacionDeCompra() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        int capacidad = 16;
        ViajeAislado viaje = crearViajeAislado(tokenAdmin, capacidad, FechaColombia.hoy().plusDays(39), "13:00");
        Integer idViajeInt = Integer.valueOf(viaje.viajeId());

        // A) 5 hilos simultáneos compitiendo por la MISMA silla libre (silla 1)
        List<String> tokens5 = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            tokens5.add(registrarUsuario("conc5_" + i));
        }

        ExecutorService poolReserva = Executors.newFixedThreadPool(5);
        CountDownLatch listosReserva = new CountDownLatch(5);
        CountDownLatch disparoReserva = new CountDownLatch(1);
        List<Future<MvcResult>> futurosReserva = new ArrayList<>();

        for (String token : tokens5) {
            futurosReserva.add(poolReserva.submit(() -> {
                listosReserva.countDown();
                disparoReserva.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(post("/reservas")
                                .header("Authorization", "Bearer " + token)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(1)))))
                        .andReturn();
            }));
        }

        assertThat(listosReserva.await(10, TimeUnit.SECONDS)).isTrue();
        disparoReserva.countDown();

        int creadas = 0;
        int conflictos = 0;
        for (Future<MvcResult> futuro : futurosReserva) {
            MvcResult res = futuro.get(20, TimeUnit.SECONDS);
            int status = res.getResponse().getStatus();
            if (status == 201) {
                creadas++;
            } else if (status == 409) {
                JsonNode err = objectMapper.readTree(res.getResponse().getContentAsString());
                assertThat(err.get("codigo").asText()).isEqualTo("SILLA_OCUPADA");
                conflictos++;
            } else {
                throw new AssertionError("Status inesperado bajo concurrencia: " + status
                        + " -> " + res.getResponse().getContentAsString());
            }
        }
        poolReserva.shutdownNow();

        assertThat(creadas).isEqualTo(1);
        assertThat(conflictos).isEqualTo(4);

        Integer sillasLibresViaje = jdbcTemplate.queryForObject(
                "SELECT sillas_libres FROM viaje WHERE id_viaje = ?", Integer.class, idViajeInt);
        Integer sillasLibresReales = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM silla WHERE id_viaje = ? AND estado = 'LIBRE'", Integer.class, idViajeInt);
        assertThat(sillasLibresViaje).isEqualTo(capacidad - 1);
        assertThat(sillasLibresReales).isEqualTo(capacidad - 1);

        // B) Invariante de cacheo viaje.sillas_libres con 4 hilos reservando sillas DISTINTAS al mismo tiempo
        List<String> tokens4 = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            tokens4.add(registrarUsuario("concDist_" + i));
        }

        ExecutorService poolDistintas = Executors.newFixedThreadPool(4);
        CountDownLatch listosDist = new CountDownLatch(4);
        CountDownLatch disparoDist = new CountDownLatch(1);
        List<Future<MvcResult>> futurosDist = new ArrayList<>();

        for (int i = 0; i < 4; i++) {
            final String tok = tokens4.get(i);
            final int numSilla = i + 2; // sillas 2, 3, 4, 5
            futurosDist.add(poolDistintas.submit(() -> {
                listosDist.countDown();
                disparoDist.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(post("/reservas")
                                .header("Authorization", "Bearer " + tok)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(numSilla)))))
                        .andReturn();
            }));
        }

        assertThat(listosDist.await(10, TimeUnit.SECONDS)).isTrue();
        disparoDist.countDown();
        for (Future<MvcResult> f : futurosDist) {
            assertThat(f.get(20, TimeUnit.SECONDS).getResponse().getStatus()).isEqualTo(201);
        }
        poolDistintas.shutdownNow();

        Integer libresTras4 = jdbcTemplate.queryForObject(
                "SELECT sillas_libres FROM viaje WHERE id_viaje = ?", Integer.class, idViajeInt);
        Integer realesTras4 = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM silla WHERE id_viaje = ? AND estado = 'LIBRE'", Integer.class, idViajeInt);
        assertThat(libresTras4).isEqualTo(capacidad - 5);
        assertThat(realesTras4).isEqualTo(capacidad - 5);

        // C) 2 hilos simultáneos llamando POST /compras/:id/cancelar sobre la MISMA compra
        String tokenCancelador = registrarUsuario("concCanc");
        MvcResult resParaCancelar = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenCancelador)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(6, 7)))))
                .andExpect(status().isCreated())
                .andReturn();
        String idReservaCancel = objectMapper.readTree(resParaCancelar.getResponse().getContentAsString())
                .get("id").asText();

        MvcResult pagoParaCancelar = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenCancelador)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", idReservaCancel,
                                "pasajeros", List.of(
                                        Map.of("silla", 6, "nombre", "Pasajero Seis", "documento", "1096660006"),
                                        Map.of("silla", 7, "nombre", "Pasajero Siete", "documento", "1097770007")
                                ),
                                "metodo", "tarjeta",
                                "tarjeta", tarjetaAprobada()
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String compraCancelarId = objectMapper.readTree(pagoParaCancelar.getResponse().getContentAsString())
                .get("compraId").asText();

        Integer libresAntesCancelar = jdbcTemplate.queryForObject(
                "SELECT sillas_libres FROM viaje WHERE id_viaje = ?", Integer.class, idViajeInt);
        assertThat(libresAntesCancelar).isEqualTo(capacidad - 7);

        ExecutorService poolCancelar = Executors.newFixedThreadPool(2);
        CountDownLatch listosCanc = new CountDownLatch(2);
        CountDownLatch disparoCanc = new CountDownLatch(1);
        List<Future<MvcResult>> futurosCanc = new ArrayList<>();

        for (int i = 0; i < 2; i++) {
            futurosCanc.add(poolCancelar.submit(() -> {
                listosCanc.countDown();
                disparoCanc.await(5, TimeUnit.SECONDS);
                return mockMvc.perform(post("/compras/{id}/cancelar", compraCancelarId)
                                .header("Authorization", "Bearer " + tokenCancelador))
                        .andReturn();
            }));
        }

        assertThat(listosCanc.await(10, TimeUnit.SECONDS)).isTrue();
        disparoCanc.countDown();

        int okCanc = 0;
        int conflictCanc = 0;
        for (Future<MvcResult> f : futurosCanc) {
            MvcResult res = f.get(20, TimeUnit.SECONDS);
            int status = res.getResponse().getStatus();
            if (status == 200) {
                okCanc++;
            } else if (status == 409) {
                JsonNode err = objectMapper.readTree(res.getResponse().getContentAsString());
                assertThat(err.get("codigo").asText()).isEqualTo("NO_CANCELABLE");
                conflictCanc++;
            } else {
                throw new AssertionError("Status inesperado al cancelar en paralelo: " + status
                        + " -> " + res.getResponse().getContentAsString());
            }
        }
        poolCancelar.shutdownNow();

        assertThat(okCanc).isEqualTo(1);
        assertThat(conflictCanc).isEqualTo(1);

        Integer pagosReembolso = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pago WHERE id_compra = ? AND tipo = 'REEMBOLSO'",
                Integer.class, Integer.valueOf(idReservaCancel));
        assertThat(pagosReembolso).isEqualTo(1);

        Integer libresDespuesCancelar = jdbcTemplate.queryForObject(
                "SELECT sillas_libres FROM viaje WHERE id_viaje = ?", Integer.class, idViajeInt);
        Integer realesDespuesCancelar = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM silla WHERE id_viaje = ? AND estado = 'LIBRE'", Integer.class, idViajeInt);
        assertThat(libresDespuesCancelar).isEqualTo(libresAntesCancelar + 2);
        assertThat(realesDespuesCancelar).isEqualTo(libresAntesCancelar + 2);
    }

    // ========================================================================
    // 5. Regresiones adversarias: límite 64 KB, Idempotency-Key inválida,
    //    concurrencia con misma llave, lease/liberación, caché L1 y limpieza por lotes
    // ========================================================================

    @Test
    void rechazaPayloadMayorA64KbConYSinContentLengthYValidaCabeceraIdempotencyKey() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenUser = registrarUsuario("lim64");
        ViajeAislado viaje = crearViajeAislado(tokenAdmin, 16, FechaColombia.hoy().plusDays(40), "07:30");

        String relleno = "A".repeat(70_000);
        byte[] payloadGrande = ("{\"viajeId\":\"" + viaje.viajeId() + "\",\"sillas\":[1],\"basura\":\""
                + relleno + "\"}").getBytes(StandardCharsets.UTF_8);
        assertThat(payloadGrande.length).isGreaterThan(65_536);

        // 1. Payload > 64 KB con Content-Length explícito -> 413 CARGA_DEMASIADO_GRANDE
        String keyConLength = "big-cl-" + UUID.randomUUID();
        mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyConLength)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadGrande))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.codigo").value("CARGA_DEMASIADO_GRANDE"))
                .andExpect(jsonPath("$.mensaje").value("El cuerpo de la solicitud supera el tamaño máximo permitido."))
                .andExpect(jsonPath("$.detalles").isMap())
                .andExpect(jsonPath("$.detalles").isEmpty());

        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_record WHERE clave = ?", Integer.class, keyConLength))
                .isZero();

        // 2. Payload > 64 KB sin Content-Length (Content-Length = -1 / Transfer-Encoding: chunked) -> 413
        String keyChunked = "big-ch-" + UUID.randomUUID();
        mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyChunked)
                        .header("Transfer-Encoding", "chunked")
                        .contentType(MediaType.APPLICATION_JSON)
                        .with(req -> {
                            MockHttpServletRequest chunked = new MockHttpServletRequest(
                                    req.getMethod(), req.getRequestURI()) {
                                @Override
                                public int getContentLength() {
                                    return -1;
                                }

                                @Override
                                public long getContentLengthLong() {
                                    return -1L;
                                }
                            };
                            req.getHeaderNames().asIterator().forEachRemaining(name ->
                                    req.getHeaders(name).asIterator().forEachRemaining(
                                            val -> chunked.addHeader(name, val)));
                            chunked.setContentType(req.getContentType());
                            chunked.setContent(payloadGrande);
                            return chunked;
                        }))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.codigo").value("CARGA_DEMASIADO_GRANDE"))
                .andExpect(jsonPath("$.mensaje").value("El cuerpo de la solicitud supera el tamaño máximo permitido."))
                .andExpect(jsonPath("$.detalles").isMap())
                .andExpect(jsonPath("$.detalles").isEmpty());

        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_record WHERE clave = ?", Integer.class, keyChunked))
                .isZero();

        // 3. Usuario no autenticado deja pasar a Spring Security (401) sin leer el body grande
        mockMvc.perform(post("/reservas")
                        .header("Idempotency-Key", "sin-auth-" + UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payloadGrande))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.codigo").value("NO_AUTENTICADO"));

        // 4. Idempotency-Key inválida vía MockMvc: vacía, espacios, > 128 chars y control permitido por firewall (\t)
        String bodyValido = json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(1)));
        for (String claveInvalida : List.of(
                "",
                "     ",
                "k".repeat(129),
                "clave\tcon\ttab"
        )) {
            assertBadRequestSinFugas(mockMvc.perform(post("/reservas")
                    .header("Authorization", "Bearer " + tokenUser)
                    .header("Idempotency-Key", claveInvalida)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(bodyValido)));
        }

        // 5. Caracteres de control bloqueados por StrictHttpFirewall (\r\n, \n, \0):
        //    verificar también directamente en IdempotencyFilter sin depender solo del firewall externo
        UsuarioAutenticado authMock = new UsuarioAutenticado(1, "cliente@kamino.test", RolUsuario.CLIENTE);
        for (String claveControl : List.of("clave-mala\r\n", "clave\ninyectada", "clave\u0000control")) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/reservas");
            req.addHeader(IdempotencyFilter.HEADER_KEY, claveControl);
            req.setContentType(MediaType.APPLICATION_JSON_VALUE);
            req.setContent(bodyValido.getBytes(StandardCharsets.UTF_8));
            MockHttpServletResponse res = new MockHttpServletResponse();
            AtomicBoolean cadenaInvocada = new AtomicBoolean(false);
            FilterChain chain = (r, s) -> cadenaInvocada.set(true);

            SecurityContextHolder.getContext().setAuthentication(
                    new UsernamePasswordAuthenticationToken(authMock, null, List.of()));
            try {
                idempotencyFilter.doFilter(req, res, chain);
            } finally {
                SecurityContextHolder.clearContext();
            }

            assertThat(cadenaInvocada.get()).isFalse();
            assertThat(res.getStatus()).isEqualTo(400);
            JsonNode err = objectMapper.readTree(res.getContentAsString());
            assertThat(err.get("codigo").asText()).isEqualTo("DATOS_INVALIDOS");
            assertThat(err.get("mensaje").isTextual()).isTrue();
            assertThat(err.get("detalles").isObject()).isTrue();
            assertSinFugas(res.getContentAsString());
        }
    }

    @Test
    void cincoHilosConcurrentesMismaIdempotencyKeyEnReservasYPagosCeroErrores500() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenUser = registrarUsuario("idempConc");
        ViajeAislado viaje = crearViajeAislado(tokenAdmin, 16, FechaColombia.hoy().plusDays(41), "08:45");
        Integer idViajeInt = Integer.valueOf(viaje.viajeId());

        // A) 5 hilos concurrentes con la MISMA Idempotency-Key en POST /reservas
        String keyReserva = "conc-res-" + UUID.randomUUID();
        String bodyReserva = json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(1)));

        List<MvcResult> resultadosReserva = ejecutarEnParalelo(5, () -> mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyReserva)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyReserva))
                .andReturn());

        int ganadoresReserva = 0;
        int replaysReserva = 0;
        int enProgresoReserva = 0;
        String bodyGanadorReserva = null;

        for (MvcResult res : resultadosReserva) {
            int status = res.getResponse().getStatus();
            assertThat(status).isNotEqualTo(500);
            if (status == 201) {
                if ("true".equals(res.getResponse().getHeader("Idempotency-Replayed"))) {
                    replaysReserva++;
                } else {
                    ganadoresReserva++;
                    bodyGanadorReserva = res.getResponse().getContentAsString();
                }
            } else if (status == 409) {
                JsonNode err = objectMapper.readTree(res.getResponse().getContentAsString());
                assertThat(err.get("codigo").asText()).isEqualTo("IDEMPOTENCIA_EN_PROGRESO");
                assertThat(res.getResponse().getHeader("Retry-After")).isEqualTo("1");
                enProgresoReserva++;
            } else {
                throw new AssertionError("Status inesperado en concurrencia de idempotencia /reservas: "
                        + status + " -> " + res.getResponse().getContentAsString());
            }
        }

        assertThat(ganadoresReserva).isEqualTo(1);
        assertThat(ganadoresReserva + replaysReserva + enProgresoReserva).isEqualTo(5);
        assertThat(bodyGanadorReserva).isNotNull();

        for (MvcResult res : resultadosReserva) {
            if (res.getResponse().getStatus() == 201) {
                assertThat(res.getResponse().getContentAsString()).isEqualTo(bodyGanadorReserva);
            }
        }

        Integer comprasCreadas = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM compra WHERE id_viaje = ?", Integer.class, idViajeInt);
        assertThat(comprasCreadas).isEqualTo(1);

        // Reintento posterior siempre reproduce exactamente la respuesta ganadora
        MvcResult replayFinalReserva = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyReserva)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyReserva))
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotency-Replayed", "true"))
                .andReturn();
        assertThat(replayFinalReserva.getResponse().getContentAsString()).isEqualTo(bodyGanadorReserva);

        // B) 5 hilos concurrentes con la MISMA Idempotency-Key en POST /pagos
        String reservaId = objectMapper.readTree(bodyGanadorReserva).get("id").asText();
        String keyPago = "conc-pag-" + UUID.randomUUID();
        String bodyPago = json(Map.of(
                "reservaId", reservaId,
                "pasajeros", List.of(Map.of("silla", 1, "nombre", "Pasajero Paralelo", "documento", "1098123456")),
                "metodo", "tarjeta",
                "tarjeta", tarjetaAprobada()
        ));

        List<MvcResult> resultadosPago = ejecutarEnParalelo(5, () -> mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyPago)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyPago))
                .andReturn());

        int ganadoresPago = 0;
        int replaysPago = 0;
        int enProgresoPago = 0;
        String bodyGanadorPago = null;

        for (MvcResult res : resultadosPago) {
            int status = res.getResponse().getStatus();
            assertThat(status).isNotEqualTo(500);
            if (status == 201) {
                if ("true".equals(res.getResponse().getHeader("Idempotency-Replayed"))) {
                    replaysPago++;
                } else {
                    ganadoresPago++;
                    bodyGanadorPago = res.getResponse().getContentAsString();
                }
            } else if (status == 409) {
                JsonNode err = objectMapper.readTree(res.getResponse().getContentAsString());
                assertThat(err.get("codigo").asText()).isEqualTo("IDEMPOTENCIA_EN_PROGRESO");
                assertThat(res.getResponse().getHeader("Retry-After")).isEqualTo("1");
                enProgresoPago++;
            } else {
                throw new AssertionError("Status inesperado en concurrencia de idempotencia /pagos: "
                        + status + " -> " + res.getResponse().getContentAsString());
            }
        }

        assertThat(ganadoresPago).isEqualTo(1);
        assertThat(ganadoresPago + replaysPago + enProgresoPago).isEqualTo(5);
        assertThat(bodyGanadorPago).isNotNull();
        assertThat(objectMapper.readTree(bodyGanadorPago).get("estado").asText()).isEqualTo("aprobado");

        for (MvcResult res : resultadosPago) {
            if (res.getResponse().getStatus() == 201) {
                assertThat(res.getResponse().getContentAsString()).isEqualTo(bodyGanadorPago);
            }
        }

        Integer cobrosEnBd = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pago WHERE id_compra = ? AND tipo = 'COBRO'",
                Integer.class, Integer.valueOf(reservaId));
        assertThat(cobrosEnBd).isEqualTo(1);

        // Reintento posterior en POST /pagos siempre reproduce exactamente la respuesta ganadora
        MvcResult replayFinalPago = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenUser)
                        .header("Idempotency-Key", keyPago)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyPago))
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotency-Replayed", "true"))
                .andReturn();
        assertThat(replayFinalPago.getResponse().getContentAsString()).isEqualTo(bodyGanadorPago);
    }

    @Test
    void permiteReintentoTrasVencimientoDeLeaseOLiberacionPorFalloYNoCachea403() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenUserA = registrarUsuario("leaseA");
        String tokenUserB = registrarUsuario("leaseB");
        ViajeAislado viaje = crearViajeAislado(tokenAdmin, 16, FechaColombia.hoy().plusDays(42), "09:30");

        Integer idUsuarioA = Integer.valueOf(objectMapper.readTree(mockMvc.perform(get("/auth/yo")
                        .header("Authorization", "Bearer " + tokenUserA))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("id").asText());

        // 1. Simular registro zombi en progreso (status_code = 0) cuyo lease de 2 min ya venció
        String keyLease = "lease-" + UUID.randomUUID();
        String bodyReserva = json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(1)));
        OffsetDateTime ahora = FechaColombia.ahora();

        jdbcTemplate.update(
                """
                INSERT INTO idempotency_record
                    (clave, id_usuario, metodo, ruta, request_hash, status_code, response_body, creado_en, expira_en)
                VALUES (?, ?, 'POST', '/reservas', ?, 0, '', ?, ?)
                """,
                keyLease, idUsuarioA, "0".repeat(64), ahora.minusMinutes(5), ahora.minusMinutes(1)
        );

        // Al estar vencido el lease, el reintento debe reemplazarlo y completar exitosamente (201)
        MvcResult r1 = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUserA)
                        .header("Idempotency-Key", keyLease)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyReserva))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist("Idempotency-Replayed"))
                .andReturn();

        Integer statusGuardado = jdbcTemplate.queryForObject(
                "SELECT status_code FROM idempotency_record WHERE clave = ?", Integer.class, keyLease);
        assertThat(statusGuardado).isEqualTo(201);

        // Y el reintento siguiente hace replay con la respuesta guardada
        MvcResult r2 = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUserA)
                        .header("Idempotency-Key", keyLease)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyReserva))
                .andExpect(status().isCreated())
                .andExpect(header().string("Idempotency-Replayed", "true"))
                .andReturn();
        assertThat(r2.getResponse().getContentAsString()).isEqualTo(r1.getResponse().getContentAsString());

        // 2. Liberación tras fallo simulado: reclamar -> liberarEnProgreso -> reintento inmediato exitoso
        String keyLiberada = "lib-" + UUID.randomUUID();
        IdempotencyService.ResultadoReclamo reclamoLiberado = idempotencyService.reclamar(
                keyLiberada, idUsuarioA, "POST", "/reservas", "a".repeat(64));
        assertThat(reclamoLiberado.idRecord()).isNotNull();
        idempotencyService.liberarEnProgreso(reclamoLiberado.idRecord());

        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_record WHERE clave = ?", Integer.class, keyLiberada))
                .isZero();

        MvcResult rLiberada = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenUserA)
                        .header("Idempotency-Key", keyLiberada)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(2)))))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist("Idempotency-Replayed"))
                .andReturn();

        // 3. Respuestas 403 NO se cachean y liberan el registro en progreso
        String reservaIdActivaA = objectMapper.readTree(rLiberada.getResponse().getContentAsString()).get("id").asText();
        MvcResult pagoA = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenUserA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", reservaIdActivaA,
                                "pasajeros", List.of(Map.of("silla", 2, "nombre", "Titular Lease", "documento", "1098444555")),
                                "metodo", "tarjeta",
                                "tarjeta", tarjetaAprobada()
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String compraIdA = objectMapper.readTree(pagoA.getResponse().getContentAsString()).get("compraId").asText();

        String key403 = "forb-" + UUID.randomUUID();
        mockMvc.perform(post("/compras/{id}/cancelar", compraIdA)
                        .header("Authorization", "Bearer " + tokenUserB)
                        .header("Idempotency-Key", key403))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_record WHERE clave = ?", Integer.class, key403))
                .isZero();

        // 4. Ruta /compras/<260 chars>/cancelar con Idempotency-Key no desborda VARCHAR(255) ni devuelve 500
        String keyRutaLarga = "long-" + UUID.randomUUID();
        MvcResult resRutaLarga = mockMvc.perform(post("/compras/{id}/cancelar", "x".repeat(260))
                        .header("Authorization", "Bearer " + tokenUserA)
                        .header("Idempotency-Key", keyRutaLarga))
                .andReturn();
        assertThat(resRutaLarga.getResponse().getStatus()).isNotEqualTo(500);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_record WHERE clave = ?", Integer.class, keyRutaLarga))
                .isZero();

        // 5. POST /api/reservas/ con barra final (404) no envenena POST /api/reservas con la misma llave
        String keyBarra = "slash-" + UUID.randomUUID();
        String bodyBarra = json(Map.of("viajeId", viaje.viajeId(), "sillas", List.of(3)));
        mockMvc.perform(post("/api/reservas/").contextPath("/api")
                        .header("Authorization", "Bearer " + tokenUserA)
                        .header("Idempotency-Key", keyBarra)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyBarra))
                .andExpect(status().isNotFound());

        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_record WHERE clave = ?", Integer.class, keyBarra))
                .isZero();

        mockMvc.perform(post("/api/reservas").contextPath("/api")
                        .header("Authorization", "Bearer " + tokenUserA)
                        .header("Idempotency-Key", keyBarra)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyBarra))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist("Idempotency-Replayed"));
    }

    @Test
    void sincronizarSillasLibresNoSeEnganaPorCacheL1DeHibernate() throws Exception {
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        int capacidadN = 16;
        ViajeAislado viaje = crearViajeAislado(tokenAdmin, capacidadN, FechaColombia.hoy().plusDays(43), "10:15");
        Integer idViaje = Integer.valueOf(viaje.viajeId());

        TransactionTemplate txRequiresNew = new TransactionTemplate(transactionManager);
        txRequiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);

        // T1 carga Viaje con N sillas libres en su caché L1 de Hibernate
        txRequiresNew.executeWithoutResult(statusT1 -> {
            Viaje viajeEnL1 = viajeRepository.findById(idViaje).orElseThrow();
            assertThat(viajeEnL1.getSillasLibres()).isEqualTo(capacidadN);

            // T2 (transacción independiente) cambia silla 1 a RESERVADA y viaje.sillas_libres a N - 1 y hace commit
            txRequiresNew.executeWithoutResult(statusT2 -> {
                jdbcTemplate.update(
                        "UPDATE silla SET estado = 'RESERVADA' WHERE id_viaje = ? AND num_silla = 1",
                        idViaje);
                jdbcTemplate.update(
                        "UPDATE viaje SET sillas_libres = ? WHERE id_viaje = ?",
                        capacidadN - 1, idViaje);
            });

            Integer sillasEnBdTrasT2 = jdbcTemplate.queryForObject(
                    "SELECT sillas_libres FROM viaje WHERE id_viaje = ?", Integer.class, idViaje);
            assertThat(sillasEnBdTrasT2).isEqualTo(capacidadN - 1);

            // T1 vuelve a liberar silla 1 (sin flush manual) dejando el conteo real en N
            // y llama a sincronizarSillasLibres con Viaje(sillasLibres=N) ya obsoleto en L1
            Silla silla1 = sillaRepository.findByViajeAndNumSillaInForUpdate(idViaje, List.of(1)).get(0);
            silla1.setEstado(EstadoSilla.LIBRE);

            expiracionReservasService.sincronizarSillasLibres(idViaje);

            // Confirma actualización en memoria y que clearAutomatically = false no desacopló entidades gestionadas
            assertThat(viajeEnL1.getSillasLibres()).isEqualTo(capacidadN);
            assertThat(entityManager.contains(viajeEnL1)).isTrue();
            assertThat(entityManager.contains(silla1)).isTrue();
        });

        // Consulta fresca en PostgreSQL tras commit de T1 confirma exactamente N (no N - 1)
        Integer sillasLibresFinal = jdbcTemplate.queryForObject(
                "SELECT sillas_libres FROM viaje WHERE id_viaje = ?", Integer.class, idViaje);
        Integer sillasRealesFinal = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM silla WHERE id_viaje = ? AND estado = 'LIBRE'", Integer.class, idViaje);
        assertThat(sillasLibresFinal).isEqualTo(capacidadN);
        assertThat(sillasRealesFinal).isEqualTo(capacidadN);
    }

    @Test
    void limpiezaAutomaticaPorLotesEliminaSoloExpiradosYConservaVigentes() throws Exception {
        String tokenUser = registrarUsuario("cleanup");
        Integer idUsuario = Integer.valueOf(objectMapper.readTree(mockMvc.perform(get("/auth/yo")
                        .header("Authorization", "Bearer " + tokenUser))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("id").asText());

        String prefijo = "batch-" + tagCorto() + "-";
        String prefijoExpirado = prefijo + "exp-";
        String prefijoVigente = prefijo + "vig-";
        OffsetDateTime ahora = FechaColombia.ahora();

        int cantidadExpirados = 525; // > 500 para verificar limpieza en múltiples lotes
        int cantidadVigentes = 3;

        List<Object[]> loteExpirados = new ArrayList<>(cantidadExpirados);
        for (int i = 0; i < cantidadExpirados; i++) {
            loteExpirados.add(new Object[]{
                    prefijoExpirado + i, idUsuario, "POST", "/reservas", "1".repeat(64),
                    201, "{\"ok\":true}", ahora.minusHours(25), ahora.minusMinutes(5)
            });
        }
        jdbcTemplate.batchUpdate(
                """
                INSERT INTO idempotency_record
                    (clave, id_usuario, metodo, ruta, request_hash, status_code, response_body, creado_en, expira_en)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                loteExpirados
        );

        for (int i = 0; i < cantidadVigentes; i++) {
            jdbcTemplate.update(
                    """
                    INSERT INTO idempotency_record
                        (clave, id_usuario, metodo, ruta, request_hash, status_code, response_body, creado_en, expira_en)
                    VALUES (?, ?, 'POST', '/reservas', ?, 201, '{"ok":true}', ?, ?)
                    """,
                    prefijoVigente + i, idUsuario, "2".repeat(64), ahora, ahora.plusHours(12)
            );
        }

        int eliminados = idempotencyCleanupScheduler.limpiarExpirados();
        assertThat(eliminados).isGreaterThanOrEqualTo(cantidadExpirados);

        Integer restantesExpirados = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_record WHERE clave LIKE ?", Integer.class, prefijoExpirado + "%");
        Integer restantesVigentes = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_record WHERE clave LIKE ?", Integer.class, prefijoVigente + "%");

        assertThat(restantesExpirados).isZero();
        assertThat(restantesVigentes).isEqualTo(cantidadVigentes);

        jdbcTemplate.update("DELETE FROM idempotency_record WHERE clave LIKE ?", prefijoVigente + "%");
    }

    private List<MvcResult> ejecutarEnParalelo(int hilos, java.util.concurrent.Callable<MvcResult> tarea)
            throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(hilos);
        CountDownLatch listos = new CountDownLatch(hilos);
        CountDownLatch disparo = new CountDownLatch(1);
        List<Future<MvcResult>> futuros = new ArrayList<>(hilos);

        for (int i = 0; i < hilos; i++) {
            futuros.add(pool.submit(() -> {
                listos.countDown();
                disparo.await(5, TimeUnit.SECONDS);
                return tarea.call();
            }));
        }

        assertThat(listos.await(10, TimeUnit.SECONDS)).isTrue();
        disparo.countDown();

        List<MvcResult> resultados = new ArrayList<>(hilos);
        try {
            for (Future<MvcResult> f : futuros) {
                resultados.add(f.get(20, TimeUnit.SECONDS));
            }
        } finally {
            pool.shutdownNow();
        }
        return resultados;
    }

    // ========================================================================
    // Helpers
    // ========================================================================

    private void assertBadRequestSinFugas(org.springframework.test.web.servlet.ResultActions actions) throws Exception {
        MvcResult result = actions
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"))
                .andExpect(jsonPath("$.mensaje").isString())
                .andExpect(jsonPath("$.detalles").isMap())
                .andReturn();
        assertSinFugas(result.getResponse().getContentAsString());
    }

    private static void assertSinFugas(String body) {
        assertThat(body)
                .doesNotContain("contrasenaHash")
                .doesNotContain("contrasena_hash")
                .doesNotContain("password")
                .doesNotContain("tokenRecuperacion")
                .doesNotContain("SQLException")
                .doesNotContain("org.hibernate")
                .doesNotContain("at com.transporte");
    }

    private String login(String correo, String contrasena) throws Exception {
        MvcResult res = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("correo", correo, "contrasena", contrasena))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private String registrarUsuario(String prefijo) throws Exception {
        String tag = tagCorto();
        MvcResult res = mockMvc.perform(post("/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(registroValido(tag, Map.of("correo", prefijo + "." + tag + "@kamino.test")))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private Map<String, Object> registroValido(String tag, Map<String, Object> overrides) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("nombres", "Camila");
        map.put("apellidos", "Pruebas");
        map.put("tipoDocumento", "CC");
        map.put("numeroDocumento", "7" + tag);
        map.put("correo", "qa." + tag + "@kamino.test");
        map.put("celular", "3101234567");
        map.put("contrasena", "ClaveQa2026");
        map.put("aceptaTerminos", true);
        map.putAll(overrides);
        return map;
    }

    private ViajeAislado crearViajeAislado(String tokenAdmin, int capacidad, LocalDate fecha, String hora)
            throws Exception {
        MvcResult rutasRes = mockMvc.perform(get("/rutas")).andExpect(status().isOk()).andReturn();
        JsonNode ruta = objectMapper.readTree(rutasRes.getResponse().getContentAsString()).get(0);
        String rutaId = ruta.get("id").asText();
        String origen = ruta.get("origen").asText();
        String destino = ruta.get("destino").asText();

        String tag = tagCorto();
        MvcResult busRes = mockMvc.perform(post("/admin/buses")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "numero", "H" + tag,
                                "placa", "HQ-" + tag.substring(0, 6),
                                "capacidad", capacidad
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String busId = objectMapper.readTree(busRes.getResponse().getContentAsString()).get("id").asText();

        MvcResult condRes = mockMvc.perform(post("/admin/conductores")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "nombres", "Andres",
                                "apellidos", "QA" + tag.substring(0, 4),
                                "licencia", "C2"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String condId = objectMapper.readTree(condRes.getResponse().getContentAsString()).get("id").asText();

        MvcResult viajeRes = mockMvc.perform(post("/admin/viajes")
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
        String viajeId = objectMapper.readTree(viajeRes.getResponse().getContentAsString()).get("id").asText();

        return new ViajeAislado(viajeId, rutaId, busId, condId, origen, destino);
    }

    private static Map<String, Object> tarjetaAprobada() {
        return Map.of(
                "numero", "4111111111111111",
                "nombre", "Usuario Prueba",
                "vence", "12/29",
                "cvv", "123",
                "cuotas", 1
        );
    }

    private String generarJwtExpirado() {
        byte[] keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) {
            byte[] padded = new byte[32];
            System.arraycopy(keyBytes, 0, padded, 0, keyBytes.length);
            keyBytes = padded;
        }
        SecretKey key = Keys.hmacShaKeyFor(keyBytes);
        Date pasado = new Date(System.currentTimeMillis() - 60_000L);
        return Jwts.builder()
                .subject("1")
                .claim("correo", "cliente@kamino.test")
                .claim("rol", "CLIENTE")
                .issuedAt(new Date(System.currentTimeMillis() - 120_000L))
                .expiration(pasado)
                .signWith(key)
                .compact();
    }

    private static String alterarUltimoCaracter(String token) {
        int idx = token.length() - 5;
        char actual = token.charAt(idx);
        char reemplazo = actual == 'A' ? 'B' : 'A';
        return token.substring(0, idx) + reemplazo + token.substring(idx + 1);
    }

    private static String construirJwtSinFirma(String headerJson, String payloadJson, String firma) {
        Base64.Encoder enc = Base64.getUrlEncoder().withoutPadding();
        return enc.encodeToString(headerJson.getBytes(StandardCharsets.UTF_8))
                + "." + enc.encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8))
                + "." + firma;
    }

    private static String tagCorto() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }

    private String json(Object obj) throws Exception {
        return objectMapper.writeValueAsString(obj);
    }

    private record ViajeAislado(
            String viajeId,
            String rutaId,
            String busId,
            String conductorId,
            String origen,
            String destino
    ) {
    }
}
