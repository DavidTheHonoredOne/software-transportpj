package com.transporte.pagos.controller;

import com.transporte.pagos.dto.CancelarPagoPendienteResponse;
import com.transporte.pagos.dto.PagoPendienteResponse;
import com.transporte.pagos.dto.PagoRequest;
import com.transporte.pagos.dto.PagoResponse;
import com.transporte.pagos.service.PagoService;
import com.transporte.usuarios.security.UsuarioAutenticado;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/pagos")
public class PagoController {

    private final PagoService pagoService;

    public PagoController(PagoService pagoService) {
        this.pagoService = pagoService;
    }

    @PostMapping
    public ResponseEntity<PagoResponse> iniciarPago(
            @RequestBody PagoRequest request,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(pagoService.iniciarPago(request, usuario));
    }

    @GetMapping("/pendientes")
    public List<PagoPendienteResponse> listarPagosPendientes(
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return pagoService.listarPagosPendientes(usuario);
    }

    @GetMapping("/{id}")
    public PagoResponse consultarPago(
            @PathVariable String id,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return pagoService.consultarPago(id, usuario);
    }

    @PostMapping("/{idPago}/cancelar-pendiente")
    public CancelarPagoPendienteResponse cancelarPagoPendiente(
            @PathVariable String idPago,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return pagoService.cancelarPagoPendiente(idPago, usuario);
    }
}
