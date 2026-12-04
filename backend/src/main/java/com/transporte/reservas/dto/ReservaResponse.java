package com.transporte.reservas.dto;

import java.util.List;

public record ReservaResponse(
        String id,
        String viajeId,
        List<Integer> sillas,
        String creadaEn,
        String expiraEn,
        String estado
) {
}
