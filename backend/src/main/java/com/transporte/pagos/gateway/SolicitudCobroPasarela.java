package com.transporte.pagos.gateway;

import com.transporte.pagos.domain.MetodoPago;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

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
        Integer cuotas,
        OffsetDateTime expiraEn
) {
    public SolicitudCobroPasarela(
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
        this(idCompra, metodo, valor, numeroTarjeta, bancoPse, tipoPersonaPse,
                correo, nombreComprador, documentoComprador, vencimientoTarjeta, cvv, nombreTitular, cuotas, null);
    }

    public SolicitudCobroPasarela(Integer idCompra, MetodoPago metodo, BigDecimal valor,
                                  String numeroTarjeta, String bancoPse, String tipoPersonaPse) {
        this(idCompra, metodo, valor, numeroTarjeta, bancoPse, tipoPersonaPse,
                null, null, null, null, null, null, null, null);
    }
}