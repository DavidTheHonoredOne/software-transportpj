package com.transporte.reservas.service;

import com.transporte.common.ExpiracionReservasHook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Ejecuta periódicamente la liberación de reservas vencidas a través del proxy Spring
 * de {@link ExpiracionReservasHook}, evitando auto-invocación de {@code @Transactional(REQUIRES_NEW)}.
 */
@Component
public class ExpiracionReservasScheduler {

    private static final Logger log = LoggerFactory.getLogger(ExpiracionReservasScheduler.class);

    private final ExpiracionReservasHook expiracionReservasHook;

    public ExpiracionReservasScheduler(ExpiracionReservasHook expiracionReservasHook) {
        this.expiracionReservasHook = expiracionReservasHook;
    }

    @Scheduled(fixedDelayString = "${app.reserva.limpieza-ms:30000}")
    public void tareaExpirarReservas() {
        try {
            expiracionReservasHook.liberarReservasExpiradas();
        } catch (Exception ex) {
            log.warn("Error al ejecutar limpieza programada de reservas expiradas", ex);
        }
    }
}
