package com.transporte.pagos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.Viaje;
import com.transporte.logistica.repository.ViajeRepository;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.Pago;
import com.transporte.pagos.domain.TipoPago;
import com.transporte.pagos.repository.PagoRepository;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.repository.CompraRepository;
import com.transporte.reservas.service.ExpiracionReservasService;
import java.time.LocalDate;
import java.time.OffsetDateTime;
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

    @Autowired
    private PagoRepository pagoRepository;

    @Autowired
    private CompraRepository compraRepository;

    @Autowired
    private ViajeRepository viajeRepository;

    @Autowired
    private ExpiracionReservasService expiracionReservasService;

    @Test
    void bloqueaModificacionLiberacionYRecobroCon409MientrasPagoSiguePendienteYSincronizaAlResolver() throws Exception {
        String tag = String.valueOf(System.nanoTime() % 1_000_000L);
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenCliente = registrarCliente("a" + tag);
        String tokenCliente2 = registrarCliente("b" + tag);

        String orig = "POrig" + tag;
        String dest = "PDest" + tag;
        String rutaId = crearRuta(tokenAdmin, orig, dest);
        try {
            String busId = crearBus(tokenAdmin, "6" + tag, "PF-" + tag, 20);
            String condId = crearConductor(tokenAdmin, "Camila", "Flujo" + tag);
            LocalDate fecha = FechaColombia.hoy().plusDays(25);
            String viajeId = crearViaje(tokenAdmin, rutaId, fecha, "14:00", busId, condId);

            // =========================================================================
            // Caso 1: Pago PSE PENDIENTE bloquea PUT /reservas/:id, DELETE /reservas/:id,
            //         POST /reservas (reemplazo) y POST /pagos (re-cobro) con 409 PAGO_PENDIENTE.
            //         Si luego la pasarela rechaza, permite editar y liberar sillas.
            // =========================================================================
            String reservaPseId = crearReserva(tokenCliente, viajeId, List.of(1));
            List<Map<String, Object>> pasajero1 = List.of(
                    Map.of("silla", 1, "nombre", "Usuario PSE", "documento", "1090111222")
            );

            MvcResult pseRes = mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaPseId,
                                    "pasajeros", pasajero1,
                                    "metodo", "pse",
                                    "pse", Map.of("banco", "Banco de pruebas (rechaza)", "tipoPersona", "natural")
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("pendiente"))
                    .andReturn();
            String pagoPseRejId = objectMapper.readTree(pseRes.getResponse().getContentAsString()).get("id").asText();

            // Modificar sillas mientras sigue PENDIENTE -> 409 PAGO_PENDIENTE
            mockMvc.perform(put("/reservas/{id}", reservaPseId)
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("sillas", List.of(1, 2)))))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("PAGO_PENDIENTE"))
                    .andExpect(jsonPath("$.mensaje").value(
                            "Tienes un pago en proceso para esta reserva. Espera la confirmación antes de cambiar tus sillas."));

            // Liberar reserva mientras sigue PENDIENTE -> 409 PAGO_PENDIENTE
            mockMvc.perform(delete("/reservas/{id}", reservaPseId)
                            .header("Authorization", "Bearer " + tokenCliente))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("PAGO_PENDIENTE"));

            // Reemplazar reserva activa mediante POST /reservas mientras sigue PENDIENTE -> 409 PAGO_PENDIENTE
            mockMvc.perform(post("/reservas")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("viajeId", viajeId, "sillas", List.of(5)))))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("PAGO_PENDIENTE"));

            // Re-cobrar mientras sigue PENDIENTE -> 409 PAGO_PENDIENTE
            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaPseId,
                                    "pasajeros", pasajero1,
                                    "metodo", "pse"
                            ))))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("PAGO_PENDIENTE"));

            // Pasarela ya resolvió a RECHAZADO: PUT /reservas/:id sincroniza el rechazo y permite cambiar sillas
            envejecerPagoParaResolucion(pagoPseRejId);

            mockMvc.perform(put("/reservas/{id}", reservaPseId)
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("sillas", List.of(2)))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.sillas[0]").value(2));

            assertThat(pagoRepository.findById(Integer.valueOf(pagoPseRejId)).orElseThrow().getEstado())
                    .isEqualTo(EstadoPago.RECHAZADO);

            mockMvc.perform(delete("/reservas/{id}", reservaPseId)
                            .header("Authorization", "Bearer " + tokenCliente))
                    .andExpect(status().isNoContent());

            // =========================================================================
            // Caso 2: Sincronización automática a APROBADO en POST /pagos cuando el pago
            //         pendiente ya aprobó en pasarela (sin generar doble cobro).
            // =========================================================================
            String reservaSyncOkId = crearReserva(tokenCliente, viajeId, List.of(3));
            List<Map<String, Object>> pasajero3 = List.of(
                    Map.of("silla", 3, "nombre", "Usuario Sync Aprobado", "documento", "1090222333")
            );

            MvcResult pseOkRes = mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaSyncOkId,
                                    "pasajeros", pasajero3,
                                    "metodo", "pse"
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("pendiente"))
                    .andReturn();
            String pagoPseOkId = objectMapper.readTree(pseOkRes.getResponse().getContentAsString()).get("id").asText();

            envejecerPagoParaResolucion(pagoPseOkId);

            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaSyncOkId,
                                    "pasajeros", pasajero3,
                                    "metodo", "pse"
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.id").value(pagoPseOkId))
                    .andExpect(jsonPath("$.estado").value("aprobado"))
                    .andExpect(jsonPath("$.compraId").isString());

            assertThat(compraRepository.findById(Integer.valueOf(reservaSyncOkId)).orElseThrow().getEstado())
                    .isEqualTo(EstadoCompra.CONFIRMADA);
            assertThat(pagoRepository.findByCompraIdCompraInAndTipoAndEstado(
                    List.of(Integer.valueOf(reservaSyncOkId)), TipoPago.COBRO, EstadoPago.APROBADO))
                    .hasSize(1);

            // =========================================================================
            // Caso 3: Si el usuario intenta editar sillas cuando el pago pendiente ya
            //         aprobó en pasarela, sincroniza y confirma la compra pero bloquea el cambio (409).
            // =========================================================================
            String reservaEditOkId = crearReserva(tokenCliente, viajeId, List.of(4));
            List<Map<String, Object>> pasajero4 = List.of(
                    Map.of("silla", 4, "nombre", "Usuario Intento Cambio", "documento", "1090444555")
            );

            MvcResult pseEditRes = mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaEditOkId,
                                    "pasajeros", pasajero4,
                                    "metodo", "pse"
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("pendiente"))
                    .andReturn();
            String pagoEditOkId = objectMapper.readTree(pseEditRes.getResponse().getContentAsString()).get("id").asText();

            envejecerPagoParaResolucion(pagoEditOkId);

            mockMvc.perform(put("/reservas/{id}", reservaEditOkId)
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("sillas", List.of(5)))))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("RESERVA_NO_ACTIVA"));

            // La confirmación persiste pese al 409 de la edición de sillas
            assertThat(compraRepository.findById(Integer.valueOf(reservaEditOkId)).orElseThrow().getEstado())
                    .isEqualTo(EstadoCompra.CONFIRMADA);
            assertThat(pagoRepository.findById(Integer.valueOf(pagoEditOkId)).orElseThrow().getEstado())
                    .isEqualTo(EstadoPago.APROBADO);

            // =========================================================================
            // Caso 4: Confirmación tardía en GET /pagos/:id tras expirar la reserva y
            //         venderse la misma silla a otro pasajero NO viola uq_tiquete_silla_activo.
            // =========================================================================
            String reservaTardiaId = crearReserva(tokenCliente, viajeId, List.of(6));
            List<Map<String, Object>> pasajero6 = List.of(
                    Map.of("silla", 6, "nombre", "Usuario Tardio", "documento", "1090666777")
            );
            MvcResult pseTardioRes = mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaTardiaId,
                                    "pasajeros", pasajero6,
                                    "metodo", "pse"
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("pendiente"))
                    .andReturn();
            String pagoTardioId = objectMapper.readTree(pseTardioRes.getResponse().getContentAsString()).get("id").asText();

            // Vencer la reserva de la silla 6 y liberar sus sillas
            Compra compraTardia = compraRepository.findById(Integer.valueOf(reservaTardiaId)).orElseThrow();
            OffsetDateTime hace15Min = FechaColombia.ahora().minusMinutes(15);
            compraTardia.setFechaHora(hace15Min);
            compraTardia.setExpiraEn(hace15Min.plusMinutes(10));
            compraRepository.saveAndFlush(compraTardia);
            expiracionReservasService.liberarReservasExpiradas();

            // Otro cliente compra la misma silla 6 legítimamente
            String reservaOtroId = crearReserva(tokenCliente2, viajeId, List.of(6));
            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente2)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaOtroId,
                                    "pasajeros", List.of(Map.of(
                                            "silla", 6,
                                            "nombre", "Nuevo Comprador",
                                            "documento", "1090888999"
                                    )),
                                    "metodo", "tarjeta",
                                    "tarjeta", Map.of(
                                            "numero", "4111111111111111",
                                            "nombre", "Nuevo Comprador",
                                            "vence", "12/28",
                                            "cvv", "123",
                                            "cuotas", 1
                                    )
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("aprobado"));

            // Llega confirmación tardía del PSE original -> se rechaza sin emitir tiquetes ni fallar con 500
            envejecerPagoParaResolucion(pagoTardioId);
            mockMvc.perform(get("/pagos/{id}", pagoTardioId)
                            .header("Authorization", "Bearer " + tokenCliente))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.estado").value("rechazado"));

            assertThat(compraRepository.findById(Integer.valueOf(reservaTardiaId)).orElseThrow().getEstado())
                    .isEqualTo(EstadoCompra.EXPIRADA);

            // =========================================================================
            // Caso 5: Tras un pago RECHAZADO con tarjeta la reserva sigue activa y permite reintentar
            // =========================================================================
            String reservaReintentoId = crearReserva(tokenCliente, viajeId, List.of(7));
            List<Map<String, Object>> pasajero7 = List.of(
                    Map.of("silla", 7, "nombre", "Usuario Reintento", "documento", "1090333444")
            );

            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaReintentoId,
                                    "pasajeros", pasajero7,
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
                                    "pasajeros", pasajero7,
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

    @Test
    void rechazaReservaOPagoDentroDeUltimos15MinutosYExpiraPendientesSiBusYaSalio() throws Exception {
        String tag = String.valueOf(System.nanoTime() % 1_000_000L);
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenCliente = registrarCliente("a" + tag);

        String orig = "VOrig" + tag;
        String dest = "VDest" + tag;
        String rutaId = crearRuta(tokenAdmin, orig, dest);
        try {
            String busId = crearBus(tokenAdmin, "7" + tag, "PV-" + tag, 20);
            String condId = crearConductor(tokenAdmin, "Mateo", "Ventana" + tag);
            LocalDate fecha = FechaColombia.hoy().plusDays(26);
            String viajeId = crearViaje(tokenAdmin, rutaId, fecha, "15:00", busId, condId);

            // Viaje que sale en 6 minutos -> rechaza crear reserva por cierre de ventas (15 min antes)
            Viaje viaje = viajeRepository.findById(Integer.valueOf(viajeId)).orElseThrow();
            OffsetDateTime salidaEn6Min = FechaColombia.ahora().plusMinutes(6);
            viaje.setFechaSalida(salidaEn6Min);
            viaje.setFechaLlegada(salidaEn6Min.plusHours(2));
            viajeRepository.saveAndFlush(viaje);

            mockMvc.perform(post("/reservas")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of("viajeId", viajeId, "sillas", List.of(1)))))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("VENTAS_CERRADAS"))
                    .andExpect(jsonPath("$.mensaje")
                            .value("Las ventas para este viaje cierran 15 minutos antes de la salida."));

            // Viaje con margen suficiente (> 15 min): se crea reserva, luego faltan 10 min -> rechaza iniciar pago
            OffsetDateTime salidaEn2Horas = FechaColombia.ahora().plusHours(2);
            viaje.setFechaSalida(salidaEn2Horas);
            viaje.setFechaLlegada(salidaEn2Horas.plusHours(2));
            viajeRepository.saveAndFlush(viaje);

            String reservaId = crearReserva(tokenCliente, viajeId, List.of(1));

            OffsetDateTime salidaEn10Min = FechaColombia.ahora().plusMinutes(10);
            viaje.setFechaSalida(salidaEn10Min);
            viaje.setFechaLlegada(salidaEn10Min.plusHours(2));
            viajeRepository.saveAndFlush(viaje);

            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaId,
                                    "pasajeros", List.of(Map.of(
                                            "silla", 1,
                                            "nombre", "Cliente Ventana",
                                            "documento", "1090777888"
                                    )),
                                    "metodo", "pse"
                            ))))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("VENTAS_CERRADAS"))
                    .andExpect(jsonPath("$.mensaje")
                            .value("Las ventas para este viaje cierran 15 minutos antes de la salida."));

            // Con salida a 25 min, inicia pago PSE pendiente; luego el bus ya salió -> expira y desaparece de pendientes
            OffsetDateTime salidaEn25Min = FechaColombia.ahora().plusMinutes(25);
            viaje.setFechaSalida(salidaEn25Min);
            viaje.setFechaLlegada(salidaEn25Min.plusHours(2));
            viajeRepository.saveAndFlush(viaje);

            mockMvc.perform(post("/pagos")
                            .header("Authorization", "Bearer " + tokenCliente)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json(Map.of(
                                    "reservaId", reservaId,
                                    "pasajeros", List.of(Map.of(
                                            "silla", 1,
                                            "nombre", "Cliente Ventana",
                                            "documento", "1090777888"
                                    )),
                                    "metodo", "pse"
                            ))))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.estado").value("pendiente"));

            OffsetDateTime yaSalio = FechaColombia.ahora().minusMinutes(2);
            viaje.setFechaSalida(yaSalio);
            viaje.setFechaLlegada(yaSalio.plusHours(2));
            viajeRepository.saveAndFlush(viaje);

            mockMvc.perform(get("/pagos/pendientes")
                            .header("Authorization", "Bearer " + tokenCliente))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.length()").value(0));

            assertThat(compraRepository.findById(Integer.valueOf(reservaId)).orElseThrow().getEstado())
                    .isEqualTo(EstadoCompra.EXPIRADA);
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

    private void envejecerPagoParaResolucion(String pagoId) {
        Pago pago = pagoRepository.findById(Integer.valueOf(pagoId)).orElseThrow();
        pago.setFechaHora(FechaColombia.ahora().minusSeconds(10));
        pagoRepository.saveAndFlush(pago);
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
        MvcResult res = mockMvc.perform(post("/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "nombres", "Test",
                                "apellidos", "Pagos",
                                "tipoDocumento", "CC",
                                "numeroDocumento", "9" + (tag.startsWith("a") ? "1" : "2") + soloDigitos,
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
                                "destino", destNormalizado(destino),
                                "duracionMin", 120,
                                "precio", 40000,
                                "activa", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("id").asText();
    }

    private static String destNormalizado(String destino) {
        return destino;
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
