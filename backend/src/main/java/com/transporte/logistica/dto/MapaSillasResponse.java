package com.transporte.logistica.dto;

import java.util.List;

public record MapaSillasResponse(
        String viajeId,
        int capacidad,
        List<Integer> ocupadas
) {
}
