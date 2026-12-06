package com.transporte.notificaciones;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;

/**
 * Habilita el envío de correos en segundo plano: los listeners post-commit
 * no bloquean la respuesta HTTP.
 */
@Configuration
@EnableAsync
public class NotificacionesAsyncConfig {
}
