package com.transporte.logistica.dto;

public record ProgramarViajeRequest(
        String rutaId,
        String fecha,
        String hora,
        String busId,
        String conductorId
) {
}
