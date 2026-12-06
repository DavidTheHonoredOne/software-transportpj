package com.transporte.pagos.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PagoResponse(
        String id,
        String estado,
        String compraId,
        String mensaje,
        String redirectUrl
) {
    public PagoResponse(String id, String estado, String compraId, String mensaje) {
        this(id, estado, compraId, mensaje, null);
    }
}