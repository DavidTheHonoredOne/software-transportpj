package com.transporte.usuarios.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.notificaciones.CorreoRecuperacion;
import com.transporte.usuarios.domain.RolUsuario;
import com.transporte.usuarios.domain.TipoDocumento;
import com.transporte.usuarios.domain.TokenRecuperacion;
import com.transporte.usuarios.domain.Usuario;
import com.transporte.usuarios.dto.GoogleLoginRequest;
import com.transporte.usuarios.dto.LoginRequest;
import com.transporte.usuarios.dto.RecuperarRequest;
import com.transporte.usuarios.dto.RecuperarResponse;
import com.transporte.usuarios.dto.RegistroRequest;
import com.transporte.usuarios.dto.RestablecerRequest;
import com.transporte.usuarios.dto.ValidarTokenResponse;
import com.transporte.usuarios.dto.SesionResponse;
import com.transporte.usuarios.dto.UsuarioResponse;
import com.transporte.usuarios.repository.TokenRecuperacionRepository;
import com.transporte.usuarios.repository.UsuarioRepository;
import com.transporte.usuarios.security.JwtService;
import com.transporte.usuarios.security.UsuarioAutenticado;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final int VENCE_RECUPERACION_MIN = 30;
    private static final Pattern EMAIL_REGEX = Pattern.compile("^\\S+@\\S+\\.\\S+$");
    private static final Pattern MAYUSCULA_REGEX = Pattern.compile("[A-Z]");
    private static final Pattern DIGITO_REGEX = Pattern.compile("\\d");

    private final UsuarioRepository usuarioRepository;
    private final TokenRecuperacionRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final ObjectMapper objectMapper;
    private final ApplicationEventPublisher eventoPublisher;
    private final String googleClientId;
    private final GoogleTokenVerifier googleTokenVerifier;

    public AuthService(
            UsuarioRepository usuarioRepository,
            TokenRecuperacionRepository tokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            ObjectMapper objectMapper,
            ApplicationEventPublisher eventoPublisher,
            @Value("${app.google.client-id:}") String googleClientId
    ) {
        this.usuarioRepository = usuarioRepository;
        this.tokenRepository = tokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.objectMapper = objectMapper;
        this.eventoPublisher = eventoPublisher;
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
        this.googleTokenVerifier = this.googleClientId.isEmpty() ? null : new GoogleTokenVerifier(this.googleClientId);
        if (this.googleClientId.isEmpty()) {
            log.warn("GOOGLE_CLIENT_ID no configurado: el login con Google usará el modo simulado de desarrollo "
                    + "y las cuentas ADMIN no podrán autenticarse por este medio.");
        }
    }

    @Transactional(readOnly = true)
    public SesionResponse login(LoginRequest request) {
        String correo = normalizarCorreo(request.correo());
        Usuario usuario = usuarioRepository.findByCorreoIgnoreCase(correo)
                .orElseThrow(() -> ApiException.unauthorized(
                        "CREDENCIALES_INVALIDAS", "El correo o la contraseña no coinciden."));

        if (usuario.getContrasenaHash() == null
                || !passwordEncoder.matches(request.contrasena(), usuario.getContrasenaHash())) {
            throw ApiException.unauthorized("CREDENCIALES_INVALIDAS", "El correo o la contraseña no coinciden.");
        }
        return crearSesion(usuario);
    }

    @Transactional
    public SesionResponse registrar(RegistroRequest request) {
        Map<String, Object> detalles = new LinkedHashMap<>();
        if (isBlank(request.nombres())) {
            detalles.put("nombres", "Escribe tus nombres.");
        }
        if (isBlank(request.apellidos())) {
            detalles.put("apellidos", "Escribe tus apellidos.");
        }
        if (request.tipoDocumento() == null) {
            detalles.put("tipoDocumento", "Elige un tipo de documento.");
        }
        if (isBlank(request.numeroDocumento())) {
            detalles.put("numeroDocumento", "Escribe tu número de documento.");
        }
        String correo = normalizarCorreo(request.correo());
        if (!EMAIL_REGEX.matcher(correo).matches()) {
            detalles.put("correo", "Escribe un correo válido.");
        }
        if (!contrasenaValida(request.contrasena())) {
            detalles.put("contrasena", "La contraseña debe tener al menos 8 caracteres, una mayúscula y un número.");
        }
        if (!Boolean.TRUE.equals(request.aceptaTerminos())) {
            detalles.put("aceptaTerminos", "Debes aceptar los términos.");
        }
        if (!detalles.isEmpty()) {
            throw ApiException.badRequest("Revisa los datos del formulario.", detalles);
        }

        if (usuarioRepository.existsByCorreoIgnoreCase(correo)) {
            throw ApiException.conflict(
                    "CORREO_REGISTRADO",
                    "Ya existe una cuenta con ese correo.",
                    Map.of("correo", "Ya existe una cuenta con ese correo."));
        }

        String documento = request.numeroDocumento().trim();
        if (usuarioRepository.existsByDocumento(documento)) {
            throw ApiException.badRequest(
                    "Ya existe una cuenta con ese número de documento.",
                    Map.of("numeroDocumento", "Ya existe una cuenta con ese número de documento."));
        }

        Usuario nuevo = new Usuario();
        nuevo.setNombre(request.nombres().trim());
        nuevo.setApellido(request.apellidos().trim());
        nuevo.setTipoDocumento(request.tipoDocumento());
        nuevo.setDocumento(documento);
        nuevo.setCorreo(correo);
        nuevo.setTelefono(request.celular() != null ? request.celular().trim() : "");
        nuevo.setContrasenaHash(passwordEncoder.encode(request.contrasena()));
        nuevo.setRol(RolUsuario.CLIENTE);
        nuevo.setFechaRegistro(FechaColombia.ahora());

        Usuario guardado = usuarioRepository.save(nuevo);
        return crearSesion(guardado);
    }

    @Transactional
    public SesionResponse ingresarConGoogle(GoogleLoginRequest request) {
        if (request == null || isBlank(request.credencial())) {
            throw ApiException.unauthorized("CREDENCIALES_INVALIDAS", "Google no confirmó tu identidad.");
        }
        GooglePerfil perfil = validarCredencialGoogle(request.credencial().trim());
        Usuario usuario = usuarioRepository.findByCorreoIgnoreCase(perfil.correo())
                .orElseGet(() -> {
                    Usuario creado = new Usuario();
                    creado.setNombre(perfil.nombres());
                    creado.setApellido(perfil.apellidos());
                    creado.setTipoDocumento(TipoDocumento.CC);
                    creado.setDocumento(null);
                    creado.setCorreo(perfil.correo());
                    creado.setTelefono("");
                    creado.setContrasenaHash(null);
                    creado.setRol(RolUsuario.CLIENTE);
                    creado.setFechaRegistro(FechaColombia.ahora());
                    return usuarioRepository.save(creado);
                });
        // El fallback local no verifica firma: nunca debe autenticar cuentas administrativas.
        if (googleTokenVerifier == null && usuario.getRol() == RolUsuario.ADMIN) {
            throw ApiException.unauthorized("CREDENCIALES_INVALIDAS", "Google no confirmó tu identidad.");
        }
        return crearSesion(usuario);
    }

    @Transactional(readOnly = true)
    public UsuarioResponse obtenerPerfil(UsuarioAutenticado auth) {
        Usuario usuario = usuarioRepository.findById(auth.idUsuario())
                .orElseThrow(() -> ApiException.unauthorized("NO_AUTENTICADO", "Tu sesión venció. Ingresa de nuevo."));
        return UsuarioResponse.from(usuario);
    }

    @Transactional
    public RecuperarResponse solicitarRecuperacion(RecuperarRequest request) {
        String correo = request != null ? normalizarCorreo(request.correo()) : "";
        if (!EMAIL_REGEX.matcher(correo).matches()) {
            throw ApiException.badRequest("Escribe un correo válido.", Map.of("correo", "Escribe un correo válido."));
        }

        usuarioRepository.findByCorreoIgnoreCase(correo).ifPresent(usuario -> {
            TokenRecuperacion token = new TokenRecuperacion();
            token.setUsuario(usuario);
            token.setToken(UUID.randomUUID().toString());
            token.setExpiraEn(FechaColombia.ahora().plusMinutes(VENCE_RECUPERACION_MIN));
            token.setUsado(Boolean.FALSE);
            tokenRepository.save(token);
            eventoPublisher.publishEvent(new CorreoRecuperacion(
                    usuario.getCorreo(), usuario.getNombre(), token.getToken()));
        });

        return new RecuperarResponse(enmascararCorreo(correo), VENCE_RECUPERACION_MIN);
    }

    @Transactional
    public SesionResponse restablecerContrasena(RestablecerRequest request) {
        if (request == null || isBlank(request.token())) {
            throw ApiException.gone("ENLACE_VENCIDO", "El enlace venció o ya se usó. Pide uno nuevo.");
        }
        TokenRecuperacion registro = tokenRepository.findByToken(request.token().trim())
                .orElseThrow(() -> ApiException.gone(
                        "ENLACE_VENCIDO", "El enlace venció o ya se usó. Pide uno nuevo."));

        if (Boolean.TRUE.equals(registro.getUsado())
                || !registro.getExpiraEn().isAfter(FechaColombia.ahora())) {
            throw ApiException.gone("ENLACE_VENCIDO", "El enlace venció o ya se usó. Pide uno nuevo.");
        }

        if (!contrasenaValida(request.contrasena())) {
            throw ApiException.badRequest(
                    "La contraseña no cumple los requisitos.",
                    Map.of("contrasena", "La contraseña debe tener al menos 8 caracteres, una mayúscula y un número."));
        }

        Usuario usuario = registro.getUsuario();
        usuario.setContrasenaHash(passwordEncoder.encode(request.contrasena()));
        registro.setUsado(Boolean.TRUE);
        usuarioRepository.save(usuario);
        tokenRepository.save(registro);
        return crearSesion(usuario);
    }

    @Transactional(readOnly = true)
    public ValidarTokenResponse validarTokenRecuperacion(String token) {
        if (isBlank(token)) {
            return new ValidarTokenResponse(
                    false,
                    "INVALIDO",
                    "El enlace de recuperación no incluye un token válido."
            );
        }
        String tokenLimpio = token.trim();
        TokenRecuperacion registro = tokenRepository.findByToken(tokenLimpio).orElse(null);
        if (registro == null) {
            return new ValidarTokenResponse(
                    false,
                    "INVALIDO",
                    "El enlace de recuperación no existe o es inválido."
            );
        }
        if (Boolean.TRUE.equals(registro.getUsado())) {
            return new ValidarTokenResponse(
                    false,
                    "USADO",
                    "Este enlace ya fue utilizado. Solicita uno nuevo."
            );
        }
        if (!registro.getExpiraEn().isAfter(FechaColombia.ahora())) {
            return new ValidarTokenResponse(
                    false,
                    "EXPIRADO",
                    "El enlace expiró. Solicita uno nuevo."
            );
        }
        return new ValidarTokenResponse(true, "VALIDO", "El enlace es válido.");
    }

    private SesionResponse crearSesion(Usuario usuario) {
        String token = jwtService.generarToken(usuario);
        return new SesionResponse(token, UsuarioResponse.from(usuario));
    }

    private GooglePerfil validarCredencialGoogle(String credencial) {
        if (googleTokenVerifier != null) {
            GoogleTokenVerifier.GooglePerfil perfil = googleTokenVerifier.verificar(credencial);
            return new GooglePerfil(perfil.correo(), perfil.nombres(), perfil.apellidos());
        }

        // Entorno local sin GOOGLE_CLIENT_ID: soporta credencial simulada del frontend o payload JWT controlado.
        if ("simulada".equals(credencial)) {
            return new GooglePerfil("google@kamino.test", "Gabriela", "Gómez");
        }
        String[] partes = credencial.split("\\.");
        if (partes.length == 3) {
            try {
                byte[] decoded = Base64.getUrlDecoder().decode(partes[1]);
                JsonNode payload = objectMapper.readTree(decoded);
                String email = normalizarCorreo(payload.path("email").asText(""));
                if (EMAIL_REGEX.matcher(email).matches() && email.length() <= 150) {
                    String nombres = truncar(payload.path("given_name").asText("Usuario"), 100, "Usuario");
                    String apellidos = truncar(payload.path("family_name").asText("Google"), 100, "Google");
                    return new GooglePerfil(email, nombres, apellidos);
                }
            } catch (Exception ignored) {
                // Caerá en 401 abajo
            }
        }
        throw ApiException.unauthorized("CREDENCIALES_INVALIDAS", "Google no confirmó tu identidad.");
    }

    private static boolean contrasenaValida(String contrasena) {
        return contrasena != null
                && contrasena.length() >= 8
                && MAYUSCULA_REGEX.matcher(contrasena).find()
                && DIGITO_REGEX.matcher(contrasena).find();
    }

    private static String normalizarCorreo(String correo) {
        return correo == null ? "" : correo.trim().toLowerCase(Locale.ROOT);
    }

    private static boolean isBlank(String texto) {
        return texto == null || texto.trim().isEmpty();
    }

    private static String truncar(String valor, int max, String porDefecto) {
        if (isBlank(valor)) {
            return porDefecto;
        }
        String limpio = valor.trim();
        return limpio.length() > max ? limpio.substring(0, max) : limpio;
    }

    private static String enmascararCorreo(String correo) {
        int arroba = correo.indexOf('@');
        if (arroba <= 0) {
            return correo;
        }
        return correo.charAt(0) + "•••" + correo.substring(arroba);
    }

    private record GooglePerfil(String correo, String nombres, String apellidos) {
    }
}
