package com.transporte.pagos.gateway;

import com.transporte.pagos.domain.EstadoPago;

public record ResultadoPasarela(
        EstadoPago estado,
        String referencia,
        String mensaje,
        String redirectUrl,
        boolean enProcesoBancario
) {
    public ResultadoPasarela(EstadoPago estado, String referencia, String mensaje) {
        this(estado, referencia, mensaje, null, false);
    }

    public ResultadoPasarela(EstadoPago estado, String referencia, String mensaje, String redirectUrl) {
        this(estado, referencia, mensaje, redirectUrl, false);
    }
}
