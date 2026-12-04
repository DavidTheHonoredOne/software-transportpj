package com.transporte.pagos.dto;

import java.util.List;

public record PagoRequest(
        String reservaId,
        List<PasajeroPagoRequest> pasajeros,
        String metodo,
        DatosTarjetaRequest tarjeta,
        DatosPseRequest pse
) {
}
