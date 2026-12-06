package com.transporte.pagos.gateway;

import com.transporte.pagos.domain.MetodoPago;
import java.math.BigDecimal;

public record SolicitudCobroPasarela(
        Integer idCompra,
        MetodoPago metodo,
        BigDecimal valor,
        String numeroTarjeta,
        String bancoPse,
        String tipoPersonaPse,
        String correo,
        String nombreComprador,
        String documentoComprador,
        String vencimientoTarjeta,
        String cvv,
        String nombreTitular,
        Integer cuotas
) {
    public SolicitudCobroPasarela(Integer idCompra, MetodoPago metodo, BigDecimal valor,
                                  String numeroTarjeta, String bancoPse, String tipoPersonaPse) {
        this(idCompra, metodo, valor, numeroTarjeta, bancoPse, tipoPersonaPse,
                null, null, null, null, null, null, null);
    }
}