package com.transporte.reservas.controller;

import com.transporte.reservas.dto.PasajeroDto;
import com.transporte.reservas.dto.TiqueteVerificacionResponse;
import com.transporte.reservas.repository.TiqueteRepository;
import com.transporte.reservas.domain.Tiquete;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/verificar-tiquete")
public class VerificacionTiqueteController {

    private final TiqueteRepository tiqueteRepository;

    public VerificacionTiqueteController(TiqueteRepository tiqueteRepository) {
        this.tiqueteRepository = tiqueteRepository;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<TiqueteVerificacionResponse> verificar(
            @RequestParam String codigo
    ) {
        Tiquete tiquete = tiqueteRepository.findByCodigo(codigo)
                .orElse(null);

        if (tiquete == null) {
            return ResponseEntity.notFound().build();
        }

        var compra = tiquete.getCompra();
        var viaje = compra.getViaje();
        String codigoCompra = compra.getCodigoCompra() != null
                ? compra.getCodigoCompra()
                : "TR-" + String.format("%06d", compra.getIdCompra());

        TiqueteVerificacionResponse response = new TiqueteVerificacionResponse(
                true,
                codigoCompra,
                new com.transporte.logistica.dto.ViajeResumenResponse(
                        String.valueOf(viaje.getIdViaje()),
                        String.valueOf(viaje.getRuta().getIdRuta()),
                        viaje.getRuta().getTerminalOrigen().getCiudad(),
                        viaje.getRuta().getTerminalDestino().getCiudad(),
                        viaje.getFechaSalida().toString(),
                        viaje.getFechaLlegada().toString(),
                        viaje.getRuta().getDuracion(),
                        viaje.getPrecio().longValue(),
                        viaje.getBus().getNumero(),
                        viaje.getBus().getCapacidad(),
                        viaje.getSillasLibres()
                ),
                tiquete.getSilla().getNumSilla(),
                new PasajeroDto(
                        tiquete.getNombrePasajero() != null ? tiquete.getNombrePasajero() : "",
                        tiquete.getDocumentoPasajero() != null ? tiquete.getDocumentoPasajero() : ""
                ),
                tiquete.getEstado().name()
        );

        return ResponseEntity.ok(response);
    }

    @GetMapping(value = "/vista", produces = MediaType.TEXT_HTML_VALUE)
    @Transactional(readOnly = true)
    public ResponseEntity<String> vista(@RequestParam String codigo) {
        Tiquete tiquete = tiqueteRepository.findByCodigo(codigo)
                .orElse(null);

        if (tiquete == null) {
            StringBuilder html = new StringBuilder();
            html.append("<!DOCTYPE html><html lang=\"es\"><head><meta charset=\"UTF-8\"><title>Tiquete no encontrado - Kamino</title>");
            html.append("<style>body{font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;}");
            html.append(".card{background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1),0 2px 4px -1px rgba(0,0,0,0.06);max-width:400px;width:100%;text-align:center;padding:2rem;}");
            html.append(".marca{color:#1e3a8a;font-weight:700;font-size:1.25rem;margin:0 0 0.5rem;}");
            html.append(".mensaje{color:#475569;font-size:1rem;margin:0 0 1rem;}");
            html.append(".btn{display:inline-block;background:#1e3a8a;color:#ffffff;text-decoration:none;padding:0.75rem 1.5rem;border-radius:8px;font-weight:600;font-size:0.95rem;margin-top:1rem;}");
            html.append(".btn:hover{background:#1e40af;}</style></head>");
            html.append("<body><div class=\"card\"><h1 class=\"marca\">Kamino</h1><p class=\"mensaje\">Tiquete no encontrado</p><p>El código no corresponde a ningún tiquete válido.</p><a href=\"/\" class=\"btn\">Volver a buscar viajes</a></div></body></html>");
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .contentType(MediaType.TEXT_HTML)
                    .body(html.toString());
        }

        var compra = tiquete.getCompra();
        var viaje = compra.getViaje();
        String codigoCompra = compra.getCodigoCompra() != null
                ? compra.getCodigoCompra()
                : "TR-" + String.format("%06d", compra.getIdCompra());
        String estadoColor = switch (tiquete.getEstado()) {
            case PAGADO -> "#10b981";
            case RESERVADO -> "#f59e0b";
            default -> "#64748b";
        };
        String estadoTexto = switch (tiquete.getEstado()) {
            case PAGADO -> "Válido";
            case RESERVADO -> "Reservado";
            case CANCELADO -> "Cancelado";
            case EXPIRADO -> "Expirado";
            case LIBERADO -> "Liberado";
            default -> tiquete.getEstado().name();
        };

        StringBuilder html = new StringBuilder();
        html.append("<!DOCTYPE html><html lang=\"es\"><head><meta charset=\"UTF-8\"><title>Verificar Tiquete - Kamino</title>");
        html.append("<style>body{font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;padding:1rem;}");
        html.append(".card{background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.1),0 2px 4px -1px rgba(0,0,0,0.06);max-width:420px;width:100%;overflow:hidden;}");
        html.append(".header{background:#1e3a8a;color:#ffffff;padding:1.5rem;text-align:center;}");
        html.append(".marca{color:#ffffff;font-weight:800;font-size:1.5rem;letter-spacing:-0.025em;margin:0;}");
        html.append(".submarca{color:#bfdbfe;font-size:0.875rem;margin:0.25rem 0 0;opacity:0.9;}");
        html.append(".codigo{color:#94a3b8;font-size:0.8125rem;font-family:ui-monospace,SFMono-Regular,monospace;margin-top:0.5rem;display:block;}");
        html.append(".body{padding:1.5rem;}");
        html.append(".row{display:flex;justify-content:space-between;gap:1rem;margin-bottom:0.875rem;padding-bottom:0.875rem;border-bottom:1px solid #f1f5f9;}");
        html.append(".row:last-child{border-bottom:none;margin-bottom:0;padding-bottom:0;}");
        html.append(".label{color:#64748b;font-size:0.75rem;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;}");
        html.append(".valor{color:#0f172a;font-size:1rem;font-weight:600;}");
        html.append(".valor-numerico{font-variant-numeric:tabular-nums;}");
        html.append(".estado{display:inline-flex;align-items:center;gap:0.5rem;padding:0.375rem 0.875rem;border-radius:9999px;font-size:0.8125rem;font-weight:700;color:#ffffff;background:").append(estadoColor).append(";}");
        html.append(".punto::before{content:'';display:inline-block;width:0.5rem;height:0.5rem;border-radius:50%;background:#ffffff;opacity:0.8;}");
        html.append(".footer{text-align:center;padding:1rem;color:#94a3b8;font-size:0.75rem;}</style></head>");
        html.append("<body><div class=\"card\"><div class=\"header\"><h1 class=\"marca\">Kamino</h1><p class=\"submarca\">Transporte intermunicipal de pasajeros</p><span class=\"codigo\">").append(codigoCompra).append("</span></div><div class=\"body\">");
        html.append("<div class=\"row\"><span class=\"label\">Viaje</span><span class=\"valor\">").append(viaje.getRuta().getTerminalOrigen().getCiudad()).append(" <span style=\"color:#64748b;font-weight:400;font-size:0.875rem;\">→</span> ").append(viaje.getRuta().getTerminalDestino().getCiudad()).append("</span></div>");
        html.append("<div class=\"row\"><span class=\"label\">Salida</span><span class=\"valor valor-numerico\">").append(viaje.getFechaSalida()).append("</span></div>");
        html.append("<div class=\"row\"><span class=\"label\">Llegada</span><span class=\"valor valor-numerico\">").append(viaje.getFechaLlegada()).append("</span></div>");
        html.append("<div class=\"row\"><span class=\"label\">Bus</span><span class=\"valor\">N.º ").append(viaje.getBus().getNumero()).append("</span></div>");
        html.append("<div class=\"row\"><span class=\"label\">Silla</span><span class=\"valor valor-numerico\">").append(tiquete.getSilla().getNumSilla()).append("</span></div>");
        html.append("<div class=\"row\"><span class=\"label\">Pasajero</span><span class=\"valor\">").append(tiquete.getNombrePasajero() != null ? tiquete.getNombrePasajero() : "-").append("</span></div>");
        html.append("<div class=\"row\"><span class=\"label\">Documento</span><span class=\"valor valor-numerico\">").append(tiquete.getDocumentoPasajero() != null ? tiquete.getDocumentoPasajero() : "-").append("</span></div>");
        html.append("<div class=\"row\"><span class=\"label\">Estado</span><span class=\"estado\"><span class=\"punto\"></span>").append(estadoTexto).append("</span></div>");
        html.append("</div><div class=\"footer\">Transporte intermunicipal · Kamino</div></div></body></html>");

        return ResponseEntity.ok()
                .contentType(MediaType.TEXT_HTML)
                .body(html.toString());
    }
}