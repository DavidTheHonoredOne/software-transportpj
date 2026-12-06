package com.transporte.notificaciones;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Envía los correos solo después de que la transacción de base de datos haya
 * hecho commit, y en segundo plano para no frenar la respuesta HTTP.
 */
@Component
public class CorreoEventListener {

    private static final Logger log = LoggerFactory.getLogger(CorreoEventListener.class);

    private final ServicioCorreo servicioCorreo;

    public CorreoEventListener(ServicioCorreo servicioCorreo) {
        this.servicioCorreo = servicioCorreo;
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void alConfirmarCompra(ComprobanteCompra comprobante) {
        try {
            servicioCorreo.enviarComprobanteCompra(comprobante);
        } catch (Exception ex) {
            log.warn("[CORREO] No se pudo procesar el comprobante {}: {}",
                    comprobante.codigoCompra(), ex.getMessage());
        }
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void alSolicitarRecuperacion(CorreoRecuperacion recuperacion) {
        try {
            servicioCorreo.enviarRecuperacionContrasena(
                    recuperacion.correoDestino(), recuperacion.nombre(), recuperacion.token());
        } catch (Exception ex) {
            log.warn("[CORREO] No se pudo procesar la recuperación de {}: {}",
                    recuperacion.correoDestino(), ex.getMessage());
        }
    }
}
