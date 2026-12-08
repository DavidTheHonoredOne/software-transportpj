package com.transporte.pagos.dto;

import java.util.List;

public record PagoPendienteResponse(
        String idPago,
        String codigoCompra,
        String idViaje,
        String origen,
        String destino,
        String fechaSalida,
        List<Integer> sillas,
        long total,
        String metodo,
        String estado,
        String urlPasarela,
        String creadoEn,
        String expiraEn
) {
}
