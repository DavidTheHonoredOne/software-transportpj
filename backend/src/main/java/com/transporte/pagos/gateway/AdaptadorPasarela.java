package com.transporte.pagos.gateway;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * Contrato de integración con la pasarela externa de pagos.
 */
public interface AdaptadorPasarela {

    ResultadoPasarela cobrar(SolicitudCobroPasarela solicitud);

    ResultadoPasarela consultarEstado(String refPasarela, OffsetDateTime creadoEn);

    ResultadoPasarela reembolsar(String refPasarelaOriginal, BigDecimal valor);
}
