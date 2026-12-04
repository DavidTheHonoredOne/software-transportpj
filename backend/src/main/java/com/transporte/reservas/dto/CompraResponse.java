package com.transporte.reservas.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.transporte.logistica.dto.ViajeResumenResponse;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record CompraResponse(
        String id,
        ViajeResumenResponse viaje,
        List<TiqueteResponse> tiquetes,
        long total,
        String metodoPago,
        String creadaEn,
        String estado,
        String canceladaEn,
        ReembolsoResumenDto reembolso
) {
}
