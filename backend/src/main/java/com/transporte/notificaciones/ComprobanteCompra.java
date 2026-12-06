package com.transporte.notificaciones;

import java.util.List;

/**
 * Datos planos del comprobante, construidos antes del commit para poder enviarlos
 * después de la transacción sin acceder a entidades JPA.
 */
public record ComprobanteCompra(
        String correoDestino,
        String nombreComprador,
        String codigoCompra,
        String origen,
        String destino,
        String fechaSalida,
        long total,
        List<String> detalleTiquetes
) {
    public ComprobanteCompra {
        detalleTiquetes = detalleTiquetes == null ? List.of() : List.copyOf(detalleTiquetes);
    }
}
