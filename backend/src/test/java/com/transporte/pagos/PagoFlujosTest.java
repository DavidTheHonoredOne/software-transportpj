package com.transporte.pagos;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.FechaColombia;
import java.time.LocalDate;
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
class PagoFlujosTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void dobleCobroConPsePendienteDevuelve409YTrasRechazoPermiteReintentar() throws Exception {
        String tag = String.valueOf(System.nanoTime() % 1_000_000L);
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenCliente = registrarCliente(tag);

        String orig = "POrig" + tag;
        String dest = "PDest" + tag;
        String rutaId = crearRuta(tokenAdmin, orig, dest);
        try {
            String busId = crearBus(tokenAdmin, "6" + tag, "PF-" + tag, 20);
            String condId = crearConductor(tokenAdmin, "Camila", "Flujo" + tag);
            LocalDate fecha = FechaColombia.hoy().plusDays(25);
            String viajeId = crearViaje(tokenAdmin, rutaId, fecha, "14:00", busId, condId);

            // Caso 1: PSE pendiente bloquea un segundo cobro con 409 PAGO_PENDIENTE
            String reservaPseId = crearReserva(tokenCliente, viajeId, List.of(1));
            List<Map<String, Object>> pasajero1 = List.of(
                    Map.of("silla", 1, "nombre", "Usuario PSE", "documento", "1090111222")
            );

            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaPseId,
                                    "pasajeros", pasajero1,
                                    "metodo", "pse",
                                    "pse", Map.of("banco", "Bancolombia", "tipoPersona", "natural")
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("pendiente"));

            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaPseId,
                                    "pasajeros", pasajero1,
                                    "metodo", "pse",
                                    "pse", Map.of("banco", "Bancolombia", "tipoPersona", "natural")
                            ))))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("PAGO_PENDIENTE"));

            mockMvc.perform(delete("/reservas/{id}", reservaPseId)
                            .header("Authorization", "Bearer " + tokenCliente))
                    .andExpect(status().isNoContent());

            // Caso 2: Tras un pago RECHAZADO la reserva sigue activa y permite reintentar hasta aprobar
            String reservaReintentoId = crearReserva(tokenCliente, viajeId, List.of(2));
            List<Map<String, Object>> pasajero2 = List.of(
                    Map.of("silla", 2, "nombre", "Usuario Reintento", "documento", "1090333444")
            );

            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaReintentoId,
                                    "pasajeros", pasajero2,
                                    "metodo", "tarjeta",
                                    "tarjeta", Map.of(
                                            "numero", "4111111111110000",
                                            "nombre", "Usuario Reintento",
                                            "vence", "12/28",
                                            "cvv", "123",
                                            "cuotas", 1
                                    )
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("rechazado"));

            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaReintentoId,
                                    "pasajeros", pasajero2,
                                    "metodo", "tarjeta",
                                    "tarjeta", Map.of(
                                            "numero", "4111111111111111",
                                            "nombre", "Usuario Reintento",
                                            "vence", "12/28",
                                            "cvv", "123",
                                            "cuotas", 1
                                    )
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("aprobado"))
                    .andExpect(jsonPath("$.compraId").isString());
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

    private String login(String correo, String contrasena) throws Exception {
        MvcResult res = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("correo", correo, "contrasena", contrasena))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private String registrarCliente(String tag) throws Exception {
        MvcResult res = mockMvc.perform(post("/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "nombres", "Test",
                                "apellidos", "Pagos",
                                "tipoDocumento", "CC",
                                "numeroDocumento", "91" + tag,
                                "correo", "pagos" + tag + "@kamino.test",
                                "celular", "3105551234",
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
