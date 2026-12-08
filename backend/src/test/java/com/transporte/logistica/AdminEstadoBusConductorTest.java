package com.transporte.logistica;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.Bus;
import com.transporte.logistica.domain.Conductor;
import com.transporte.logistica.domain.EstadoViaje;
import com.transporte.logistica.domain.Ruta;
import com.transporte.logistica.domain.Viaje;
import com.transporte.logistica.repository.BusRepository;
import com.transporte.logistica.repository.ConductorRepository;
import com.transporte.logistica.repository.RutaRepository;
import com.transporte.logistica.repository.ViajeRepository;
import java.time.OffsetDateTime;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class AdminEstadoBusConductorTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private RutaRepository rutaRepository;

    @Autowired
    private BusRepository busRepository;

    @Autowired
    private ConductorRepository conductorRepository;

    @Autowired
    private ViajeRepository viajeRepository;

    @Test
    void busCambioEstadoYIntegridadCompleta() throws Exception {
        String tag = uniqueTag();
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenCliente = login("cliente@kamino.test", "Cliente123");

        String rutaId = crearRuta(tokenAdmin, "Bogota" + tag, "Tunja" + tag);
        String busId = crearBus(tokenAdmin, "B" + tag, "PL" + tag);
        String conductorId = crearConductor(tokenAdmin, "Carlos" + tag, "Ruiz");

        // 1. 403 con rol CLIENTE
        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "mantenimiento"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        // 2. 400 con estado inválido / null / vacío
        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Collections.singletonMap("estado", null))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"));

        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"));

        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "en_viaje"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"));

        // 3. 404 con ID inexistente
        mockMvc.perform(patch("/admin/buses/{id}/estado", "99999999")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "mantenimiento"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("NO_ENCONTRADO"));

        // 4. 200 OK sin viajes + normalización de espacios/mayúsculas + idempotencia + reactivación
        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "  Mantenimiento  "))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("mantenimiento"));

        // Idempotencia en mismo estado
        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "mantenimiento"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("mantenimiento"));

        // Rechaza programar viaje nuevo con bus en mantenimiento
        String fechaManana = FechaColombia.hoy().plusDays(1).toString();
        mockMvc.perform(post("/admin/viajes")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "rutaId", rutaId,
                                "fecha", fechaManana,
                                "hora", "09:00",
                                "busId", busId,
                                "conductorId", conductorId
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"));

        // Reactivar a estado operativo siempre permitido
        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "DISPONIBLE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("disponible"));

        // 5. Viaje finalizado (fechaLlegada <= ahora) + viaje cancelado NO bloquean y el pasado sigue consultable
        OffsetDateTime ahora = FechaColombia.ahora();
        Viaje viajePasado = crearViajeDirecto(
                rutaId,
                busId,
                conductorId,
                ahora.minusHours(3),
                ahora.minusMinutes(45),
                EstadoViaje.FINALIZADO
        );
        crearViajeDirecto(
                rutaId,
                busId,
                conductorId,
                ahora.plusHours(6),
                ahora.plusHours(8),
                EstadoViaje.CANCELADO
        );

        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "inactivo"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("inactivo"));

        // El viaje pasado sigue consultable en /viajes/{id} y /admin/viajes
        mockMvc.perform(get("/viajes/{id}", viajePasado.getIdViaje()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(String.valueOf(viajePasado.getIdViaje())));

        mockMvc.perform(get("/admin/viajes")
                        .param("fecha", FechaColombia.aFechaLocal(viajePasado.getFechaSalida()).toString())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + viajePasado.getIdViaje() + "')]").isNotEmpty());

        // GET /admin/buses refleja estado inactivo
        mockMvc.perform(get("/admin/buses")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + busId + "')].estado").value(hasItem("inactivo")));

        // Rechaza programar viaje nuevo con bus inactivo
        mockMvc.perform(post("/admin/viajes")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "rutaId", rutaId,
                                "fecha", fechaManana,
                                "hora", "10:00",
                                "busId", busId,
                                "conductorId", conductorId
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"));

        // Reactivar bus
        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "disponible"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("disponible"));

        // 6. 409 con viaje futuro (fechaSalida = ahora + 3 h)
        String conductorOtroId = crearConductor(tokenAdmin, "Lucia" + tag, "Mora");
        Viaje viajeFuturo = crearViajeDirecto(
                rutaId,
                busId,
                conductorOtroId,
                ahora.plusHours(3),
                ahora.plusHours(5),
                EstadoViaje.PROGRAMADO
        );

        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "mantenimiento"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("BUS_CON_VIAJES_PROGRAMADOS"))
                .andExpect(jsonPath("$.detalles.viajesProgramados").value(1));

        viajeFuturo.setEstado(EstadoViaje.CANCELADO);
        viajeRepository.saveAndFlush(viajeFuturo);

        // 7. 409 en ruta (fechaSalida = ahora - 30 min, fechaLlegada = ahora + 2 min)
        Viaje viajeEnRuta = crearViajeDirecto(
                rutaId,
                busId,
                conductorOtroId,
                ahora.minusMinutes(30),
                ahora.plusMinutes(2),
                EstadoViaje.EN_CURSO
        );

        mockMvc.perform(patch("/admin/buses/{id}/estado", busId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "inactivo"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("BUS_EN_RUTA"))
                .andExpect(jsonPath("$.detalles.viajeId").value(String.valueOf(viajeEnRuta.getIdViaje())))
                .andExpect(jsonPath("$.detalles.finalizaEn").value(FechaColombia.toIso(viajeEnRuta.getFechaLlegada())));

        // Cancelar el viaje en ruta para dejar el test limpio si se reconsulta
        viajeEnRuta.setEstado(EstadoViaje.CANCELADO);
        viajeRepository.saveAndFlush(viajeEnRuta);
    }

    @Test
    void conductorCambioEstadoYIntegridadCompleta() throws Exception {
        String tag = uniqueTag();
        String tokenAdmin = login("admin@kamino.test", "Admin1234");
        String tokenCliente = login("cliente@kamino.test", "Cliente123");

        String rutaId = crearRuta(tokenAdmin, "Cali" + tag, "Popayan" + tag);
        String busId = crearBus(tokenAdmin, "C" + tag, "CD" + tag);
        String conductorId = crearConductor(tokenAdmin, "Andres" + tag, "Gomez");

        // 1. 403 con rol CLIENTE
        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenCliente)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "inactivo"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("SIN_PERMISO"));

        // 2. 400 con estado inválido / null / vacío
        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Collections.singletonMap("estado", null))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"));

        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "mantenimiento"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"));

        // 3. 404 con ID inexistente
        mockMvc.perform(patch("/admin/conductores/{id}/estado", "99999999")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "inactivo"))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("NO_ENCONTRADO"));

        // 4. 200 OK sin viajes + normalización + idempotencia + rechazo al programar viaje + reactivación
        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "  INACTIVO  "))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("inactivo"));

        // Idempotencia
        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "inactivo"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("inactivo"));

        // GET /admin/conductores refleja estado inactivo
        mockMvc.perform(get("/admin/conductores")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + conductorId + "')].estado").value(hasItem("inactivo")));

        // Rechaza programar viaje con conductor inactivo
        String fechaManana = FechaColombia.hoy().plusDays(1).toString();
        mockMvc.perform(post("/admin/viajes")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of(
                                "rutaId", rutaId,
                                "fecha", fechaManana,
                                "hora", "11:00",
                                "busId", busId,
                                "conductorId", conductorId
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DATOS_INVALIDOS"));

        // Reactivar conductor
        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", " disponible "))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("disponible"));

        // 5. Viaje pasado (fechaLlegada <= ahora) NO bloquea y sigue consultable
        OffsetDateTime ahora = FechaColombia.ahora();
        Viaje viajePasado = crearViajeDirecto(
                rutaId,
                busId,
                conductorId,
                ahora.minusHours(4),
                ahora.minusMinutes(45),
                EstadoViaje.FINALIZADO
        );

        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "inactivo"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("inactivo"));

        mockMvc.perform(get("/viajes/{id}", viajePasado.getIdViaje()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(String.valueOf(viajePasado.getIdViaje())));

        // Reactivar
        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "disponible"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("disponible"));

        // 6. 409 con viaje futuro (fechaSalida = ahora + 3 h)
        String busOtroId = crearBus(tokenAdmin, "D" + tag, "DE" + tag);
        Viaje viajeFuturo = crearViajeDirecto(
                rutaId,
                busOtroId,
                conductorId,
                ahora.plusHours(3),
                ahora.plusHours(5),
                EstadoViaje.PROGRAMADO
        );

        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "inactivo"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CONDUCTOR_CON_VIAJES_PROGRAMADOS"))
                .andExpect(jsonPath("$.detalles.viajesProgramados").value(1));

        viajeFuturo.setEstado(EstadoViaje.CANCELADO);
        viajeRepository.saveAndFlush(viajeFuturo);

        // 7. 409 en ruta (fechaSalida = ahora - 30 min, fechaLlegada = ahora + 2 min)
        Viaje viajeEnRuta = crearViajeDirecto(
                rutaId,
                busOtroId,
                conductorId,
                ahora.minusMinutes(30),
                ahora.plusMinutes(2),
                EstadoViaje.EN_CURSO
        );

        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "inactivo"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CONDUCTOR_EN_RUTA"))
                .andExpect(jsonPath("$.detalles.viajeId").value(String.valueOf(viajeEnRuta.getIdViaje())))
                .andExpect(jsonPath("$.detalles.finalizaEn").value(FechaColombia.toIso(viajeEnRuta.getFechaLlegada())));

        // 200 OK reactivando aunque tenga viajes activos (siempre permitido)
        mockMvc.perform(patch("/admin/conductores/{id}/estado", conductorId)
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("estado", "disponible"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("en_viaje"));

        viajeEnRuta.setEstado(EstadoViaje.CANCELADO);
        viajeRepository.saveAndFlush(viajeEnRuta);
    }

    private Viaje crearViajeDirecto(
            String rutaId,
            String busId,
            String conductorId,
            OffsetDateTime salida,
            OffsetDateTime llegada,
            EstadoViaje estado
    ) {
        Ruta ruta = rutaRepository.findById(Integer.valueOf(rutaId)).orElseThrow();
        Bus bus = busRepository.findById(Integer.valueOf(busId)).orElseThrow();
        Conductor conductor = conductorRepository.findById(Integer.valueOf(conductorId)).orElseThrow();

        Viaje viaje = new Viaje();
        viaje.setRuta(ruta);
        viaje.setBus(bus);
        viaje.setConductor(conductor);
        viaje.setFechaSalida(salida);
        viaje.setFechaLlegada(llegada);
        viaje.setSillasLibres(bus.getCapacidad());
        viaje.setPrecio(ruta.getPrecioBase());
        viaje.setEstado(estado);
        return viajeRepository.saveAndFlush(viaje);
    }

    private String login(String correo, String contrasena) throws Exception {
        MvcResult res = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("correo", correo, "contrasena", contrasena))))
                .andExpect(status().isOk())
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
                                "precio", 35000,
                                "activa", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return json.get("id").asText();
    }

    private String crearBus(String tokenAdmin, String numero, String placa) throws Exception {
        MvcResult res = mockMvc.perform(post("/admin/buses")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("numero", numero, "placa", placa, "capacidad", 24))))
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

    private String json(Object obj) throws Exception {
        return objectMapper.writeValueAsString(obj);
    }

    private static String uniqueTag() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }
}
