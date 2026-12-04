package com.transporte.pagos.gateway;

import com.transporte.pagos.domain.MetodoPago;
import java.math.BigDecimal;

public record SolicitudCobroPasarela(
        Integer idCompra,
        MetodoPago metodo,
        BigDecimal valor,
        String numeroTarjeta,
        String bancoPse,
        String tipoPersonaPse
) {
}
