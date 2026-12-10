package com.transporte.common.idempotency;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Ejecuta periódicamente la limpieza por lotes de registros de idempotencia expirados a través
 * del proxy Spring de {@link IdempotencyService}, evitando auto-invocación {@code @Transactional}.
 */
@Component
public class IdempotencyCleanupScheduler {

    private static final Logger log = LoggerFactory.getLogger(IdempotencyCleanupScheduler.class);
    private static final int MAX_LOTES_POR_EJECUCION = 20;

    private final IdempotencyService idempotencyService;

    public IdempotencyCleanupScheduler(IdempotencyService idempotencyService) {
        this.idempotencyService = idempotencyService;
    }

    @Scheduled(fixedDelayString = "${app.idempotencia.limpieza-ms:3600000}")
    public void tareaLimpiarExpirados() {
        try {
            int total = limpiarExpirados();
            if (total > 0) {
                log.debug("Limpieza programada de idempotencia eliminó {} registros expirados.", total);
            }
        } catch (Exception ex) {
            log.warn("Error al ejecutar limpieza programada de registros de idempotencia", ex);
        }
    }

    public int limpiarExpirados() {
        int totalEliminados = 0;
        for (int lote = 0; lote < MAX_LOTES_POR_EJECUCION; lote++) {
            int eliminados = idempotencyService.eliminarLoteExpirados();
            totalEliminados += eliminados;
            if (eliminados < IdempotencyService.TAMANO_LOTE_LIMPIEZA) {
                break;
            }
        }
        return totalEliminados;
    }
}
