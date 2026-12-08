package com.transporte.reservas.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Map;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ReservaResponse(
        String id,
        String viajeId,
        List<Integer> sillas,
        String creadaEn,
        String expiraEn,
        String estado,
        Map<String, Object> detalles,
        Map<String, Object> pagoPendiente
) {
    public ReservaResponse(
            String id,
            String viajeId,
            List<Integer> sillas,
            String creadaEn,
            String expiraEn,
            String estado
    ) {
        this(id, viajeId, sillas, creadaEn, expiraEn, estado, null, null);
    }
}
