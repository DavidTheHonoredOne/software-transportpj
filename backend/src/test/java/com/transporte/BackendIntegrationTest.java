package com.transporte;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.FechaColombia;
import com.transporte.pagos.domain.Pago;
import com.transporte.pagos.domain.TipoPago;
import com.transporte.pagos.repository.PagoRepository;
import com.transporte.reservas.domain.Cancelacion;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.repository.CancelacionRepository;
import com.transporte.reservas.repository.CompraRepository;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class BackendIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CompraRepository compraRepository;

    @Autowired
    private CancelacionRepository cancelacionRepository;

    @Autowired
    private PagoRepository pagoRepository;

    @Test
    void flujoCompletoLogisticaReservasPagosYCancelaciones() throws Exception {
        String tag = String.valueOf(System.currentTimeMillis() % 100000);
        String tokenCliente = login("cliente@kamino.test", "Cliente123");
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenOtro = registrarOtroUsuario(tag);

        // 1. Endpoints públicos sembrados por DataSeeder
        mockMvc.perform(get("/ciudades"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").isString());

        mockMvc.perform(get("/rutas"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].origen").isString());

        LocalDate manana = FechaColombia.hoy().plusDays(1);
        MvcResult viajesRes = mockMvc.perform(get("/viajes")
                        .param("origen", "Pamplona")
                        .param("destino", "Cúcuta")
                        .param("fecha", manana.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].sillasLibres").value(40))
                .andReturn();

        JsonNode viajesJson = objectMapper.readTree(viajesRes.getResponse().getContentAsString());
        String viajeSeedId = viajesJson.get(0).get("id").asText();

        mockMvc.perform(get("/viajes/disponibilidad")
                        .param("origen", "Pamplona")
                        .param("destino", "Cúcuta")
                        .param("desde", FechaColombia.hoy().toString())
                        .param("dias", "7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(7));

        mockMvc.perform(get("/viajes/{id}", viajeSeedId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(viajeSeedId));

        mockMvc.perform(get("/viajes/{id}/sillas", viajeSeedId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.capacidad").value(40));

        // 2. Autorización admin (403 para cliente)
        mockMvc.perform(get("/admin/rutas")
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        // 3. Admin: rutas, buses, conductores y viajes + 409 cruces
        String orig = "Orig" + tag;
        String dest = "Dest" + tag;
        MvcResult rutaRes = mockMvc.perform(post("/admin/rutas")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "origen", orig,
                                "destino", dest,
                                "duracionMin", 120,
                                "precio", 40000,
                                "activa", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.origen").value(orig))
                .andReturn();
        String rutaId = objectMapper.readTree(rutaRes.getResponse().getContentAsString()).get("id").asText();

        // Duplicado -> 409 RUTA_DUPLICADA
        mockMvc.perform(post("/admin/rutas")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "origen", orig,
                                "destino", dest,
                                "duracionMin", 120,
                                "precio", 40000,
                                "activa", true
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("RUTA_DUPLICADA"));

        // PUT /admin/rutas/{id}
        mockMvc.perform(put("/admin/rutas/{id}", rutaId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "origen", orig,
                                "destino", dest,
                                "duracionMin", 150,
                                "precio", 45000,
                                "activa", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.duracionMin").value(150))
                .andExpect(jsonPath("$.precio").value(45000));

        String bus1Id = crearBus(tokenAdmin, "9" + tag, "AAA-" + tag, 20);
        String bus2Id = crearBus(tokenAdmin, "8" + tag, "BBB-" + tag, 20);
        mockMvc.perform(post("/admin/buses")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("numero", "9" + tag, "placa", "ZZZ-" + tag, "capacidad", 20))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("BUS_DUPLICADO"));

        String cond1Id = crearConductor(tokenAdmin, "Luis", "Prueba" + tag, "C2");
        String cond2Id = crearConductor(tokenAdmin, "Mario", "Prueba" + tag, "C2");

        mockMvc.perform(get("/admin/conductores")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].viajesHoy").isNumber());

        LocalDate fechaFutura = FechaColombia.hoy().plusDays(20);
        MvcResult viajeAdminRes = mockMvc.perform(post("/admin/viajes")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "rutaId", rutaId,
                                "fecha", fechaFutura.toString(),
                                "hora", "10:00",
                                "busId", bus1Id,
                                "conductorId", cond1Id
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.busId").value(bus1Id))
                .andReturn();
        String viajeId = objectMapper.readTree(viajeAdminRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(get("/viajes/{id}/sillas", viajeId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.capacidad").value(20))
                .andExpect(jsonPath("$.ocupadas.length()").value(0));

        // 409 CRUCE_BUS
        mockMvc.perform(post("/admin/viajes")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "rutaId", rutaId,
                                "fecha", fechaFutura.toString(),
                                "hora", "11:00",
                                "busId", bus1Id,
                                "conductorId", cond2Id
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CRUCE_BUS"))
                .andExpect(jsonPath("$.detalles.conflicto.viajeId").value(viajeId))
                .andExpect(jsonPath("$.detalles.busesLibres").isArray())
                .andExpect(jsonPath("$.detalles.conductoresLibres").isArray());

        // 409 CRUCE_CONDUCTOR
        mockMvc.perform(post("/admin/viajes")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "rutaId", rutaId,
                                "fecha", fechaFutura.toString(),
                                "hora", "11:00",
                                "busId", bus2Id,
                                "conductorId", cond1Id
                        ))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CRUCE_CONDUCTOR"))
                .andExpect(jsonPath("$.detalles.conflicto.viajeId").value(viajeId));

        // 4. Reservas: crear, 409 silla ocupada, PUT 5x5 sin reiniciar expiraEn, DELETE, expiración on-demand
        MvcResult res1 = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viajeId, "sillas", List.of(1, 2, 3, 4, 5)))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.estado").value("activa"))
                .andExpect(jsonPath("$.sillas.length()").value(5))
                .andReturn();
        JsonNode res1Json = objectMapper.readTree(res1.getResponse().getContentAsString());
        String reservaId = res1Json.get("id").asText();
        String expiraOriginal = res1Json.get("expiraEn").asText();

        mockMvc.perform(get("/viajes/{id}", viajeId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sillasLibres").value(15));

        // Otro usuario intenta reservar silla 1 -> 409 SILLA_OCUPADA
        mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenOtro)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viajeId, "sillas", List.of(1, 6)))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("SILLA_OCUPADA"))
                .andExpect(jsonPath("$.detalles.sillas[0]").value(1));

        // PUT /reservas/:id cambiando 5 sillas por otras 5 (prueba trigger + expiraEn intacto)
        mockMvc.perform(put("/reservas/{id}", reservaId)
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("sillas", List.of(6, 7, 8, 9, 10)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expiraEn").value(expiraOriginal))
                .andExpect(jsonPath("$.sillas[0]").value(6))
                .andExpect(jsonPath("$.sillas[4]").value(10));

        // DELETE /reservas/:id libera sillas
        mockMvc.perform(delete("/reservas/{id}", reservaId)
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/viajes/{id}", viajeId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sillasLibres").value(20));

        // Expiración on-demand -> 410 RESERVA_EXPIRADA y sillas liberadas
        MvcResult resExp = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viajeId, "sillas", List.of(11, 12)))))
                .andExpect(status().isCreated())
                .andReturn();
        String reservaExpId = objectMapper.readTree(resExp.getResponse().getContentAsString()).get("id").asText();

        Compra compraExp = compraRepository.findById(Integer.valueOf(reservaExpId)).orElseThrow();
        OffsetDateTime hace11Min = FechaColombia.ahora().minusMinutes(11);
        compraExp.setFechaHora(hace11Min);
        compraExp.setExpiraEn(hace11Min.plusMinutes(10));
        compraRepository.saveAndFlush(compraExp);

        mockMvc.perform(get("/reservas/{id}", reservaExpId)
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.codigo").value("RESERVA_EXPIRADA"));

        mockMvc.perform(get("/viajes/{id}", viajeId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sillasLibres").value(20));

        // 5. Pagos (tarjeta rechazada, tarjeta aprobada, PSE pendiente) y Compras
        MvcResult resPago = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viajeId, "sillas", List.of(1, 2)))))
                .andExpect(status().isCreated())
                .andReturn();
        String reservaPagoId = objectMapper.readTree(resPago.getResponse().getContentAsString()).get("id").asText();

        List<Map<String, Object>> pasajeros = List.of(
                Map.of("silla", 1, "nombre", "Sowil Vargas", "documento", "1090000001"),
                Map.of("silla", 2, "nombre", "Ana Rojas", "documento", "1090000099")
        );

        // Tarjeta terminada en 0000 -> rechazado (reserva sigue activa)
        mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", reservaPagoId,
                                "pasajeros", pasajeros,
                                "metodo", "tarjeta",
                                "tarjeta", Map.of(
                                        "numero", "4111111111110000",
                                        "nombre", "Sowil Vargas",
                                        "vence", "12/28",
                                        "cvv", "123",
                                        "cuotas", 1
                                )
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.estado").value("rechazado"));

        // Tarjeta válida -> aprobado + compraId
        MvcResult pagoOkRes = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", reservaPagoId,
                                "pasajeros", pasajeros,
                                "metodo", "tarjeta",
                                "tarjeta", Map.of(
                                        "numero", "4111111111111111",
                                        "nombre", "Sowil Vargas",
                                        "vence", "12/28",
                                        "cvv", "123",
                                        "cuotas", 1
                                )
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.estado").value("aprobado"))
                .andExpect(jsonPath("$.compraId").isString())
                .andReturn();
        String compraId = objectMapper.readTree(pagoOkRes.getResponse().getContentAsString()).get("compraId").asText();

        mockMvc.perform(get("/compras/{id}", compraId)
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(compraId))
                .andExpect(jsonPath("$.total").value(90000))
                .andExpect(jsonPath("$.tiquetes.length()").value(2));

        mockMvc.perform(get("/compras/{id}", compraId)
                        .header("Authorization", "Bearer " + tokenOtro))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        // PSE pendiente
        MvcResult resPse = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenOtro)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viajeId, "sillas", List.of(3)))))
                .andExpect(status().isCreated())
                .andReturn();
        String reservaPseId = objectMapper.readTree(resPse.getResponse().getContentAsString()).get("id").asText();

        MvcResult pagoPseRes = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenOtro)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", reservaPseId,
                                "pasajeros", List.of(Map.of(
                                        "silla", 3,
                                        "nombre", "Otro Usuario",
                                        "documento", "1090009999"
                                )),
                                "metodo", "pse",
                                "pse", Map.of("banco", "Bancolombia", "tipoPersona", "natural")
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.estado").value("pendiente"))
                .andReturn();
        String pagoPseId = objectMapper.readTree(pagoPseRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(get("/pagos/{id}", pagoPseId)
                        .header("Authorization", "Bearer " + tokenOtro))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(pagoPseId));

        // Liberar reserva PSE para limpiar silla 3
        mockMvc.perform(delete("/reservas/{id}", reservaPseId)
                        .header("Authorization", "Bearer " + tokenOtro))
                .andExpect(status().isNoContent());

        // 6. Listado y Cancelación >24h (90%) con múltiples pasajeros
        mockMvc.perform(get("/compras").param("filtro", "proximos")
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").isString());

        mockMvc.perform(get("/compras/{id}/reembolso", compraId)
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.porcentaje").value(90))
                .andExpect(jsonPath("$.valor").value(81000));

        mockMvc.perform(post("/compras/{id}/cancelar", compraId)
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("cancelada"))
                .andExpect(jsonPath("$.reembolso.porcentaje").value(90))
                .andExpect(jsonPath("$.reembolso.valor").value(81000));

        // Verificar pago de REEMBOLSO y 2 cancelaciones asociadas en BD
        Compra compraCancelada = compraRepository.findByCodigoCompra(compraId).orElseThrow();
        List<Cancelacion> cancelaciones = cancelacionRepository.findByCompraId(compraCancelada.getIdCompra());
        assertThat(cancelaciones).hasSize(2);
        Pago pagoReembolso = pagoRepository.findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                compraCancelada.getIdCompra(), TipoPago.REEMBOLSO, com.transporte.pagos.domain.EstadoPago.APROBADO)
                .orElseThrow();
        assertThat(FechaColombia.aPesos(pagoReembolso.getValor())).isEqualTo(81000L);

        // Segunda cancelación -> 409 NO_CANCELABLE
        mockMvc.perform(post("/compras/{id}/cancelar", compraId)
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("NO_CANCELABLE"));

        // Sillas liberadas
        mockMvc.perform(get("/viajes/{id}", viajeId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sillasLibres").value(20));

        // 7. Cancelación <2h (0% reembolso, sin Pago de valor 0, cumpliendo chk_cancelacion_regla_reembolso)
        OffsetDateTime salidaCercana = FechaColombia.ahora().plusMinutes(70);
        MvcResult viajeCercanoRes = mockMvc.perform(post("/admin/viajes")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "rutaId", rutaId,
                                "fecha", FechaColombia.aFechaLocal(salidaCercana).toString(),
                                "hora", salidaCercana.toLocalTime().format(DateTimeFormatter.ofPattern("HH:mm")),
                                "busId", bus2Id,
                                "conductorId", cond2Id
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String viajeCercanoId = objectMapper.readTree(viajeCercanoRes.getResponse().getContentAsString())
                .get("id").asText();

        MvcResult res0 = mockMvc.perform(post("/reservas")
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("viajeId", viajeCercanoId, "sillas", List.of(4)))))
                .andExpect(status().isCreated())
                .andReturn();
        String res0Id = objectMapper.readTree(res0.getResponse().getContentAsString()).get("id").asText();

        MvcResult pago0Res = mockMvc.perform(post("/pagos")
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "reservaId", res0Id,
                                "pasajeros", List.of(Map.of(
                                        "silla", 4,
                                        "nombre", "Sowil Vargas",
                                        "documento", "1090000001"
                                )),
                                "metodo", "tarjeta",
                                "tarjeta", Map.of(
                                        "numero", "4111111111111111",
                                        "nombre", "Sowil Vargas",
                                        "vence", "12/28",
                                        "cvv", "123",
                                        "cuotas", 1
                                )
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String compra0Id = objectMapper.readTree(pago0Res.getResponse().getContentAsString()).get("compraId").asText();

        mockMvc.perform(post("/compras/{id}/cancelar", compra0Id)
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("cancelada"))
                .andExpect(jsonPath("$.reembolso.porcentaje").value(0))
                .andExpect(jsonPath("$.reembolso.valor").value(0));

        mockMvc.perform(get("/compras").param("filtro", "cancelados")
                        .header("Authorization", "Bearer " + tokenCliente))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].estado").value("cancelada"));
    }

    private String login(String correo, String contrasena) throws Exception {
        MvcResult res = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("correo", correo, "contrasena", contrasena))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private String registrarOtroUsuario(String tag) throws Exception {
        MvcResult res = mockMvc.perform(post("/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "nombres", "Otro",
                                "apellidos", "Usuario",
                                "tipoDocumento", "CC",
                                "numeroDocumento", "99" + tag,
                                "correo", "otro" + tag + "@kamino.test",
                                "celular", "3009998877",
                                "contrasena", "Clave1234",
                                "aceptaTerminos", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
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

    private String crearConductor(String tokenAdmin, String nombres, String apellidos, String licencia)
            throws Exception {
        MvcResult res = mockMvc.perform(post("/admin/conductores")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("nombres", nombres, "apellidos", apellidos, "licencia", licencia))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    private String json(Object obj) throws Exception {
        return objectMapper.writeValueAsString(obj);
    }
}
