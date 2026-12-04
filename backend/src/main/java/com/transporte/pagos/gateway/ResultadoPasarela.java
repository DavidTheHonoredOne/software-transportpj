package com.transporte.pagos.gateway;

import com.transporte.pagos.domain.EstadoPago;

public record ResultadoPasarela(
        EstadoPago estado,
        String referencia,
        String mensaje
) {
}
