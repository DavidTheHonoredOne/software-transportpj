package com.transporte.reservas.controller;

import com.transporte.reservas.dto.ActualizarReservaRequest;
import com.transporte.reservas.dto.CrearReservaRequest;
import com.transporte.reservas.dto.ReservaResponse;
import com.transporte.reservas.service.ReservaService;
import com.transporte.usuarios.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/reservas")
public class ReservaController {

    private final ReservaService reservaService;

    public ReservaController(ReservaService reservaService) {
        this.reservaService = reservaService;
    }

    @PostMapping
    public ResponseEntity<ReservaResponse> crearReserva(
            @Valid @RequestBody CrearReservaRequest request,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(reservaService.crearReserva(request, usuario));
    }

    @PutMapping("/{id}")
    public ReservaResponse actualizarReserva(
            @PathVariable String id,
            @Valid @RequestBody ActualizarReservaRequest request,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return reservaService.actualizarReserva(id, request, usuario);
    }

    @GetMapping("/{id}")
    public ReservaResponse obtenerReserva(
            @PathVariable String id,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return reservaService.obtenerReserva(id, usuario);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> liberarReserva(
            @PathVariable String id,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        reservaService.liberarReserva(id, usuario);
        return ResponseEntity.noContent().build();
    }
}
