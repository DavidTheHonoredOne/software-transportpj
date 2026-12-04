package com.transporte.reservas.controller;

import com.transporte.reservas.dto.CompraResponse;
import com.transporte.reservas.dto.CotizacionReembolsoResponse;
import com.transporte.reservas.service.CompraService;
import com.transporte.usuarios.security.UsuarioAutenticado;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/compras")
public class CompraController {

    private final CompraService compraService;

    public CompraController(CompraService compraService) {
        this.compraService = compraService;
    }

    @GetMapping
    public List<CompraResponse> listarCompras(
            @RequestParam(defaultValue = "") String filtro,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return compraService.listarCompras(filtro, usuario);
    }

    @GetMapping("/{id}")
    public CompraResponse obtenerCompra(
            @PathVariable String id,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return compraService.obtenerCompra(id, usuario);
    }

    @GetMapping("/{id}/reembolso")
    public CotizacionReembolsoResponse cotizarReembolso(
            @PathVariable String id,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return compraService.cotizarReembolso(id, usuario);
    }

    @PostMapping("/{id}/cancelar")
    public CompraResponse cancelarCompra(
            @PathVariable String id,
            @AuthenticationPrincipal UsuarioAutenticado usuario
    ) {
        return compraService.cancelarCompra(id, usuario);
    }
}
