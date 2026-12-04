package com.transporte.logistica.controller;

import com.transporte.logistica.dto.DisponibilidadDiaResponse;
import com.transporte.logistica.dto.MapaSillasResponse;
import com.transporte.logistica.dto.RutaResponse;
import com.transporte.logistica.dto.ViajeResumenResponse;
import com.transporte.logistica.service.LogisticaPublicService;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class LogisticaPublicController {

    private final LogisticaPublicService logisticaPublicService;

    public LogisticaPublicController(LogisticaPublicService logisticaPublicService) {
        this.logisticaPublicService = logisticaPublicService;
    }

    @GetMapping("/ciudades")
    public List<String> listarCiudades() {
        return logisticaPublicService.listarCiudades();
    }

    @GetMapping("/rutas")
    public List<RutaResponse> listarRutas() {
        return logisticaPublicService.listarRutasActivas();
    }

    @GetMapping("/viajes")
    public List<ViajeResumenResponse> buscarViajes(
            @RequestParam(defaultValue = "") String origen,
            @RequestParam(defaultValue = "") String destino,
            @RequestParam(defaultValue = "") String fecha
    ) {
        return logisticaPublicService.buscarViajes(origen, destino, fecha);
    }

    @GetMapping("/viajes/disponibilidad")
    public List<DisponibilidadDiaResponse> consultarDisponibilidad(
            @RequestParam(defaultValue = "") String origen,
            @RequestParam(defaultValue = "") String destino,
            @RequestParam(defaultValue = "") String desde,
            @RequestParam(defaultValue = "7") int dias
    ) {
        return logisticaPublicService.consultarDisponibilidad(origen, destino, desde, dias);
    }

    @GetMapping("/viajes/{id}")
    public ViajeResumenResponse obtenerViaje(@PathVariable String id) {
        return logisticaPublicService.obtenerViaje(id);
    }

    @GetMapping("/viajes/{id}/sillas")
    public MapaSillasResponse obtenerMapaSillas(@PathVariable String id) {
        return logisticaPublicService.obtenerMapaSillas(id);
    }
}
