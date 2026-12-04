package com.transporte.common;

import com.transporte.logistica.domain.Bus;
import com.transporte.logistica.domain.Conductor;
import com.transporte.logistica.domain.EstadoBus;
import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.EstadoViaje;
import com.transporte.logistica.domain.Ruta;
import com.transporte.logistica.domain.Silla;
import com.transporte.logistica.domain.Terminal;
import com.transporte.logistica.domain.Viaje;
import com.transporte.logistica.repository.BusRepository;
import com.transporte.logistica.repository.ConductorRepository;
import com.transporte.logistica.repository.RutaRepository;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.logistica.repository.TerminalRepository;
import com.transporte.logistica.repository.ViajeRepository;
import com.transporte.usuarios.domain.RolUsuario;
import com.transporte.usuarios.domain.TipoDocumento;
import com.transporte.usuarios.domain.Usuario;
import com.transporte.usuarios.repository.UsuarioRepository;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Inicializador idempotente de datos semilla para desarrollo y pruebas locales.
 */
@Component
public class DataSeeder implements CommandLineRunner {

    private static final int CAPACIDAD_ESTANDAR = 40;
    private static final int DIAS_ADELANTE = 14;

    private final TerminalRepository terminalRepository;
    private final BusRepository busRepository;
    private final ConductorRepository conductorRepository;
    private final RutaRepository rutaRepository;
    private final UsuarioRepository usuarioRepository;
    private final ViajeRepository viajeRepository;
    private final SillaRepository sillaRepository;
    private final PasswordEncoder passwordEncoder;

    public DataSeeder(
            TerminalRepository terminalRepository,
            BusRepository busRepository,
            ConductorRepository conductorRepository,
            RutaRepository rutaRepository,
            UsuarioRepository usuarioRepository,
            ViajeRepository viajeRepository,
            SillaRepository sillaRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.terminalRepository = terminalRepository;
        this.busRepository = busRepository;
        this.conductorRepository = conductorRepository;
        this.rutaRepository = rutaRepository;
        this.usuarioRepository = usuarioRepository;
        this.viajeRepository = viajeRepository;
        this.sillaRepository = sillaRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {
        Map<String, Terminal> terminales = sembrarTerminales();
        List<Bus> buses = sembrarBuses();
        List<Conductor> conductores = sembrarConductores();
        List<Ruta> rutasActivas = sembrarRutas(terminales);
        sembrarUsuarios();
        sembrarViajesProximos14Dias(rutasActivas, buses, conductores);
    }

    private Map<String, Terminal> sembrarTerminales() {
        List<Terminal> existentes = terminalRepository.findAll();
        Map<String, Terminal> porCiudad = new HashMap<>();
        for (Terminal t : existentes) {
            porCiudad.put(FechaColombia.normalizarTexto(t.getCiudad()), t);
        }

        List<String[]> definiciones = List.of(
                new String[]{"Terminal de Transporte de Pamplona", "Pamplona", "Calle 5 # 1-50"},
                new String[]{"Terminal de Transporte de Cúcuta", "Cúcuta", "Avenida 7 # 1N-30"},
                new String[]{"Terminal de Transporte de Bucaramanga", "Bucaramanga", "Transversal Metropolitana Km 2"},
                new String[]{"Terminal de Transporte Salitre", "Bogotá", "Diagonal 23 # 69A-55"}
        );

        for (String[] def : definiciones) {
            String key = FechaColombia.normalizarTexto(def[1]);
            if (!porCiudad.containsKey(key)) {
                Terminal t = new Terminal();
                t.setNombre(def[0]);
                t.setCiudad(def[1]);
                t.setDireccion(def[2]);
                porCiudad.put(key, terminalRepository.save(t));
            }
        }
        return porCiudad;
    }

    private List<Bus> sembrarBuses() {
        List<String[]> definiciones = List.of(
                new String[]{"214", "TPK-214", "DISPONIBLE"},
                new String[]{"131", "SXM-131", "DISPONIBLE"},
                new String[]{"097", "WFN-097", "DISPONIBLE"},
                new String[]{"108", "UVR-108", "MANTENIMIENTO"},
                new String[]{"152", "TPK-152", "DISPONIBLE"},
                new String[]{"063", "SXM-063", "DISPONIBLE"},
                new String[]{"175", "WFN-175", "DISPONIBLE"},
                new String[]{"220", "UVR-220", "DISPONIBLE"},
                new String[]{"089", "TPK-089", "DISPONIBLE"},
                new String[]{"301", "SXM-301", "DISPONIBLE"},
                new String[]{"256", "WFN-256", "DISPONIBLE"},
                new String[]{"118", "UVR-118", "DISPONIBLE"}
        );

        List<Bus> resultado = new ArrayList<>(definiciones.size());
        for (String[] def : definiciones) {
            Bus bus = busRepository.findByNumero(def[0]).orElseGet(() -> {
                Bus nuevo = new Bus();
                nuevo.setNumero(def[0]);
                nuevo.setPlaca(def[1]);
                nuevo.setCapacidad(CAPACIDAD_ESTANDAR);
                nuevo.setDistribucion("2+2");
                nuevo.setEstado(EstadoBus.valueOf(def[2]));
                return busRepository.save(nuevo);
            });
            resultado.add(bus);
        }
        return resultado;
    }

    private List<Conductor> sembrarConductores() {
        List<String[]> definiciones = List.of(
                new String[]{"Carlos", "Pérez", "1090100001", "3001112233"},
                new String[]{"Marta", "Gómez", "1090100002", "3114445566"},
                new String[]{"Jorge", "Díaz", "1090100003", "3125556677"},
                new String[]{"Luz", "Ortega", "1090100004", "3002223344"},
                new String[]{"Andrés", "Mora", "1090100005", "3003334455"},
                new String[]{"Paula", "Ríos", "1090100006", "3004445566"},
                new String[]{"Diego", "Suárez", "1090100007", "3005556677"},
                new String[]{"Sandra", "León", "1090100008", "3006667788"},
                new String[]{"Hernán", "Castro", "1090100009", "3007778899"},
                new String[]{"Rosa", "Jaimes", "1090100010", "3008889900"},
                new String[]{"Iván", "Parra", "1090100011", "3009990011"},
                new String[]{"Nubia", "Rincón", "1090100012", "3011112233"}
        );

        List<Conductor> resultado = new ArrayList<>(definiciones.size());
        for (String[] def : definiciones) {
            Conductor conductor = conductorRepository.findByDocumento(def[2]).orElseGet(() -> {
                Conductor nuevo = new Conductor();
                nuevo.setNombres(def[0]);
                nuevo.setApellidos(def[1]);
                nuevo.setDocumento(def[2]);
                nuevo.setNumeroLicencia("C2");
                nuevo.setTelefono(def[3]);
                nuevo.setEstado(Boolean.TRUE);
                return conductorRepository.save(nuevo);
            });
            resultado.add(conductor);
        }
        return resultado;
    }

    private List<Ruta> sembrarRutas(Map<String, Terminal> terminales) {
        List<RutaSeed> definiciones = List.of(
                new RutaSeed("Pamplona", "Cúcuta", 135, 35000L, true),
                new RutaSeed("Pamplona", "Bucaramanga", 270, 55000L, true),
                new RutaSeed("Cúcuta", "Pamplona", 135, 35000L, true),
                new RutaSeed("Bucaramanga", "Pamplona", 270, 55000L, true),
                new RutaSeed("Cúcuta", "Bucaramanga", 360, 65000L, true),
                new RutaSeed("Bucaramanga", "Cúcuta", 360, 65000L, true),
                new RutaSeed("Pamplona", "Bogotá", 660, 120000L, false)
        );

        List<Ruta> activas = new ArrayList<>();
        for (RutaSeed def : definiciones) {
            Terminal orig = terminales.get(FechaColombia.normalizarTexto(def.origen()));
            Terminal dest = terminales.get(FechaColombia.normalizarTexto(def.destino()));
            Ruta ruta = rutaRepository.findByTerminalOrigenAndTerminalDestino(orig, dest).orElseGet(() -> {
                Ruta nueva = new Ruta();
                nueva.setTerminalOrigen(orig);
                nueva.setTerminalDestino(dest);
                nueva.setDuracion(def.duracionMin());
                nueva.setPrecioBase(FechaColombia.dePesos(def.precio()));
                nueva.setActiva(def.activa());
                return rutaRepository.save(nueva);
            });
            if (Boolean.TRUE.equals(ruta.getActiva())) {
                activas.add(ruta);
            }
        }
        return activas;
    }

    private void sembrarUsuarios() {
        crearUsuarioSiNoExiste(
                "cliente@kamino.test",
                "Sowil",
                "Vargas",
                TipoDocumento.CC,
                "1090000001",
                "3000000001",
                "Cliente123",
                RolUsuario.CLIENTE
        );
        crearUsuarioSiNoExiste(
                "admin@kamino.test",
                "Ana",
                "Díaz",
                TipoDocumento.CC,
                "1090000002",
                "3000000002",
                "Admin1234",
                RolUsuario.ADMIN
        );
        crearUsuarioSiNoExiste(
                "google@kamino.test",
                "Gabriela",
                "Gómez",
                TipoDocumento.CC,
                null,
                "",
                null,
                RolUsuario.CLIENTE
        );
    }

    private void crearUsuarioSiNoExiste(
            String correo,
            String nombre,
            String apellido,
            TipoDocumento tipoDoc,
            String documento,
            String telefono,
            String contrasenaPlana,
            RolUsuario rol
    ) {
        if (usuarioRepository.findByCorreoIgnoreCase(correo).isPresent()) {
            return;
        }
        Usuario u = new Usuario();
        u.setNombre(nombre);
        u.setApellido(apellido);
        u.setTipoDocumento(tipoDoc);
        u.setDocumento(documento);
        u.setCorreo(correo);
        u.setTelefono(telefono);
        u.setContrasenaHash(contrasenaPlana != null ? passwordEncoder.encode(contrasenaPlana) : null);
        u.setRol(rol);
        u.setFechaRegistro(FechaColombia.ahora());
        usuarioRepository.save(u);
    }

    private void sembrarViajesProximos14Dias(
            List<Ruta> rutasActivas,
            List<Bus> todosBuses,
            List<Conductor> todosConductores
    ) {
        List<Bus> busesOperativos = todosBuses.stream()
                .filter(b -> b.getEstado() == EstadoBus.DISPONIBLE)
                .toList();
        List<Conductor> conductoresActivos = todosConductores.stream()
                .filter(c -> Boolean.TRUE.equals(c.getEstado()))
                .toList();

        if (busesOperativos.isEmpty() || conductoresActivos.isEmpty()) {
            return;
        }

        LocalDate hoy = FechaColombia.hoy();
        OffsetDateTime rangoInicio = FechaColombia.inicioDelDia(hoy.minusDays(1));
        OffsetDateTime rangoFin = FechaColombia.finDelDia(hoy.plusDays(DIAS_ADELANTE + 1L));

        List<Viaje> existentes = viajeRepository.findActivosEnRango(
                rangoInicio, rangoFin, EstadoViaje.CANCELADO);

        Set<String> clavesExistentes = new HashSet<>();
        Map<Integer, List<OffsetDateTime[]>> agendaBus = new HashMap<>();
        Map<Integer, List<OffsetDateTime[]>> agendaConductor = new HashMap<>();

        for (Viaje v : existentes) {
            clavesExistentes.add(claveViaje(v.getRuta().getIdRuta(), v.getFechaSalida()));
            OffsetDateTime[] intervalo = new OffsetDateTime[]{v.getFechaSalida(), v.getFechaLlegada()};
            agendaBus.computeIfAbsent(v.getBus().getIdBus(), k -> new ArrayList<>()).add(intervalo);
            agendaConductor.computeIfAbsent(v.getConductor().getIdConductor(), k -> new ArrayList<>()).add(intervalo);
        }

        Map<String, List<String>> horariosPorRuta = Map.of(
                "pamplona->cucuta", List.of("06:30", "10:00", "14:30", "19:00"),
                "cucuta->pamplona", List.of("05:00", "09:00", "13:00", "17:30"),
                "pamplona->bucaramanga", List.of("05:30", "11:00", "16:00"),
                "bucaramanga->pamplona", List.of("06:00", "12:30", "17:00"),
                "cucuta->bucaramanga", List.of("09:00", "15:00"),
                "bucaramanga->cucuta", List.of("07:00", "14:00")
        );

        List<Viaje> nuevosViajes = new ArrayList<>();
        int desplazamiento = existentes.size();

        for (int dia = 0; dia <= DIAS_ADELANTE; dia++) {
            LocalDate fecha = hoy.plusDays(dia);
            for (Ruta ruta : rutasActivas) {
                String claveRuta = FechaColombia.normalizarTexto(ruta.getTerminalOrigen().getCiudad())
                        + "->"
                        + FechaColombia.normalizarTexto(ruta.getTerminalDestino().getCiudad());
                List<String> horas = horariosPorRuta.getOrDefault(claveRuta, List.of("08:00", "14:00"));

                for (String horaTexto : horas) {
                    OffsetDateTime salida = FechaColombia.enBogota(fecha, LocalTime.parse(horaTexto));
                    String clave = claveViaje(ruta.getIdRuta(), salida);
                    if (clavesExistentes.contains(clave)) {
                        continue;
                    }

                    OffsetDateTime llegada = salida.plusMinutes(ruta.getDuracion());
                    Bus busLibre = elegirBusLibre(busesOperativos, agendaBus, salida, llegada, desplazamiento);
                    Conductor conductorLibre = elegirConductorLibre(
                            conductoresActivos, agendaConductor, salida, llegada, desplazamiento);

                    if (busLibre == null || conductorLibre == null) {
                        continue;
                    }

                    OffsetDateTime[] intervalo = new OffsetDateTime[]{salida, llegada};
                    agendaBus.computeIfAbsent(busLibre.getIdBus(), k -> new ArrayList<>()).add(intervalo);
                    agendaConductor.computeIfAbsent(conductorLibre.getIdConductor(), k -> new ArrayList<>())
                            .add(intervalo);
                    clavesExistentes.add(clave);
                    desplazamiento++;

                    Viaje viaje = new Viaje();
                    viaje.setRuta(ruta);
                    viaje.setBus(busLibre);
                    viaje.setConductor(conductorLibre);
                    viaje.setFechaSalida(salida);
                    viaje.setFechaLlegada(llegada);
                    viaje.setSillasLibres(busLibre.getCapacidad());
                    viaje.setPrecio(ruta.getPrecioBase());
                    viaje.setEstado(EstadoViaje.PROGRAMADO);
                    nuevosViajes.add(viaje);
                }
            }
        }

        if (nuevosViajes.isEmpty()) {
            return;
        }

        List<Viaje> guardados = viajeRepository.saveAll(nuevosViajes);
        viajeRepository.flush();

        List<Silla> todasLasSillas = new ArrayList<>();
        for (Viaje viaje : guardados) {
            int capacidad = viaje.getBus().getCapacidad();
            for (int num = 1; num <= capacidad; num++) {
                Silla silla = new Silla();
                silla.setViaje(viaje);
                silla.setNumSilla(num);
                silla.setEstado(EstadoSilla.LIBRE);
                todasLasSillas.add(silla);
            }
        }
        sillaRepository.saveAll(todasLasSillas);
        sillaRepository.flush();
    }

    private static Bus elegirBusLibre(
            List<Bus> buses,
            Map<Integer, List<OffsetDateTime[]>> agenda,
            OffsetDateTime salida,
            OffsetDateTime llegada,
            int desplazamiento
    ) {
        int n = buses.size();
        for (int i = 0; i < n; i++) {
            Bus candidato = buses.get((i + desplazamiento) % n);
            if (estaLibre(agenda.get(candidato.getIdBus()), salida, llegada)) {
                return candidato;
            }
        }
        return null;
    }

    private static Conductor elegirConductorLibre(
            List<Conductor> conductores,
            Map<Integer, List<OffsetDateTime[]>> agenda,
            OffsetDateTime salida,
            OffsetDateTime llegada,
            int desplazamiento
    ) {
        int n = conductores.size();
        for (int i = 0; i < n; i++) {
            Conductor candidato = conductores.get((i + desplazamiento) % n);
            if (estaLibre(agenda.get(candidato.getIdConductor()), salida, llegada)) {
                return candidato;
            }
        }
        return null;
    }

    private static boolean estaLibre(
            List<OffsetDateTime[]> intervalos,
            OffsetDateTime salida,
            OffsetDateTime llegada
    ) {
        if (intervalos == null) {
            return true;
        }
        for (OffsetDateTime[] ocupado : intervalos) {
            if (ocupado[0].isBefore(llegada) && salida.isBefore(ocupado[1])) {
                return false;
            }
        }
        return true;
    }

    private static String claveViaje(Integer idRuta, OffsetDateTime salida) {
        return idRuta + "|" + salida.toInstant().getEpochSecond();
    }

    private record RutaSeed(String origen, String destino, int duracionMin, long precio, boolean activa) {
    }
}
