package com.transporte.pagos.gateway;

import com.transporte.pagos.domain.EstadoPago;

public record ResultadoPasarela(
        EstadoPago estado,
        String referencia,
        String mensaje,
        String redirectUrl
) {
    public ResultadoPasarela(EstadoPago estado, String referencia, String mensaje) {
        this(estado, referencia, mensaje, null);
    }
}