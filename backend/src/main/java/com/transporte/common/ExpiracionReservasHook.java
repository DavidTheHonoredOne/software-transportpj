package com.transporte.common;

/**
 * Puerto para disparar la liberación de reservas vencidas antes de consultar disponibilidad o sillas.
 */
public interface ExpiracionReservasHook {

    void liberarReservasExpiradas();

    void liberarReservasExpiradasPorViaje(Integer idViaje);
}
