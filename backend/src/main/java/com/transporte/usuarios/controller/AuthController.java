package com.transporte.usuarios.controller;

import com.transporte.usuarios.dto.GoogleLoginRequest;
import com.transporte.usuarios.dto.LoginRequest;
import com.transporte.usuarios.dto.RecuperarRequest;
import com.transporte.usuarios.dto.RecuperarResponse;
import com.transporte.usuarios.dto.RegistroRequest;
import com.transporte.usuarios.dto.RestablecerRequest;
import com.transporte.usuarios.dto.SesionResponse;
import com.transporte.usuarios.dto.ValidarTokenResponse;
import com.transporte.usuarios.dto.UsuarioResponse;
import com.transporte.usuarios.security.UsuarioAutenticado;
import com.transporte.usuarios.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public SesionResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/registro")
    public ResponseEntity<SesionResponse> registro(@Valid @RequestBody RegistroRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.registrar(request));
    }

    @PostMapping("/google")
    public SesionResponse google(@Valid @RequestBody GoogleLoginRequest request) {
        return authService.ingresarConGoogle(request);
    }

    @GetMapping("/yo")
    public UsuarioResponse yo(@AuthenticationPrincipal UsuarioAutenticado usuario) {
        return authService.obtenerPerfil(usuario);
    }

    @PostMapping("/recuperar")
    public ResponseEntity<RecuperarResponse> recuperar(@Valid @RequestBody RecuperarRequest request) {
        return ResponseEntity.accepted().body(authService.solicitarRecuperacion(request));
    }

    @PostMapping("/restablecer")
    public SesionResponse restablecer(@Valid @RequestBody RestablecerRequest request) {
        return authService.restablecerContrasena(request);
    }

    @GetMapping("/recuperar/validar")
    public ResponseEntity<ValidarTokenResponse> validar(@RequestParam String token) {
        return ResponseEntity.ok(authService.validarTokenRecuperacion(token));
    }
}
