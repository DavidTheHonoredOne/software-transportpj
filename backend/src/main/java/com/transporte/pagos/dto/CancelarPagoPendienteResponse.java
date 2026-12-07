package com.transporte.pagos.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record CancelarPagoPendienteResponse(
        String accion,
        String codigoCompra,
        Boolean liberado,
        String mensaje
) {
    public static CancelarPagoPendienteResponse aprobado(String codigoCompra) {
        return new CancelarPagoPendienteResponse(
                "APROBADO",
                codigoCompra,
                null,
                "¡Tu pago ya fue aprobado! Tus tiquetes están listos."
        );
    }

    public static CancelarPagoPendienteResponse cancelado() {
        return new CancelarPagoPendienteResponse(
                "CANCELADO",
                null,
                Boolean.TRUE,
                "Intento de pago cancelado. Ya puedes elegir tus sillas nuevamente."
        );
    }
}
