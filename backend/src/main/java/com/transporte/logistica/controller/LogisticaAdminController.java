package com.transporte.logistica.controller;

import com.transporte.logistica.dto.BusRequest;
import com.transporte.logistica.dto.BusResponse;
import com.transporte.logistica.dto.CambiarEstadoRequest;
import com.transporte.logistica.dto.ConductorRequest;
import com.transporte.logistica.dto.ConductorResponse;
import com.transporte.logistica.dto.ProgramarViajeRequest;
import com.transporte.logistica.dto.RutaRequest;
import com.transporte.logistica.dto.RutaResponse;
import com.transporte.logistica.dto.ViajeAdminResponse;
import com.transporte.logistica.service.LogisticaAdminService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/admin")
public class LogisticaAdminController {

    private final LogisticaAdminService logisticaAdminService;

    public LogisticaAdminController(LogisticaAdminService logisticaAdminService) {
        this.logisticaAdminService = logisticaAdminService;
    }

    @GetMapping("/rutas")
    public List<RutaResponse> listarRutas() {
        return logisticaAdminService.listarRutas();
    }

    @PostMapping("/rutas")
    public ResponseEntity<RutaResponse> crearRuta(@Valid @RequestBody RutaRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(logisticaAdminService.crearRuta(request));
    }

    @PutMapping("/rutas/{id}")
    public RutaResponse actualizarRuta(@PathVariable String id, @Valid @RequestBody RutaRequest request) {
        return logisticaAdminService.actualizarRuta(id, request);
    }

    @GetMapping("/buses")
    public List<BusResponse> listarBuses() {
        return logisticaAdminService.listarBuses();
    }

    @PostMapping("/buses")
    public ResponseEntity<BusResponse> crearBus(@Valid @RequestBody BusRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(logisticaAdminService.crearBus(request));
    }

    @PatchMapping("/buses/{id}/estado")
    public BusResponse cambiarEstadoBus(
            @PathVariable String id,
            @RequestBody(required = false) CambiarEstadoRequest request
    ) {
        return logisticaAdminService.cambiarEstadoBus(id, request);
    }

    @GetMapping("/conductores")
    public List<ConductorResponse> listarConductores() {
        return logisticaAdminService.listarConductores();
    }

    @PostMapping("/conductores")
    public ResponseEntity<ConductorResponse> crearConductor(@Valid @RequestBody ConductorRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(logisticaAdminService.crearConductor(request));
    }

    @PatchMapping("/conductores/{id}/estado")
    public ConductorResponse cambiarEstadoConductor(
            @PathVariable String id,
            @RequestBody(required = false) CambiarEstadoRequest request
    ) {
        return logisticaAdminService.cambiarEstadoConductor(id, request);
    }

    @GetMapping("/viajes")
    public List<ViajeAdminResponse> listarViajes(@RequestParam(required = false) String fecha) {
        return logisticaAdminService.listarViajesPorFecha(fecha);
    }

    @PostMapping("/viajes")
    public ResponseEntity<ViajeAdminResponse> programarViaje(@Valid @RequestBody ProgramarViajeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(logisticaAdminService.programarViaje(request));
    }
}
