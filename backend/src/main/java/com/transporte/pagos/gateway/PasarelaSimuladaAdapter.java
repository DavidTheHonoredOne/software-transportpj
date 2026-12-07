package com.transporte.pagos.gateway;

import com.transporte.common.FechaColombia;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Implementación simulada de {@link AdaptadorPasarela} que replica los casos de prueba
 * del mock del frontend (tarjeta aprobada/rechazada, PSE pendiente y resolución por banco).
 */
@Component
public class PasarelaSimuladaAdapter implements AdaptadorPasarela {

    private final String endpointURL;
    private final String apiKey;
    private final long esperaPseSegundos;

    public PasarelaSimuladaAdapter(
            @Value("${app.pasarela.endpoint-url}") String endpointURL,
            @Value("${app.pasarela.api-key}") String apiKey,
            @Value("${app.pasarela.espera-pse-segundos:4}") long esperaPseSegundos
    ) {
        this.endpointURL = endpointURL;
        this.apiKey = apiKey;
        this.esperaPseSegundos = esperaPseSegundos;
    }

    public String getEndpointURL() {
        return endpointURL;
    }

    public String getApiKey() {
        return apiKey;
    }

    @Override
    public ResultadoPasarela cobrar(SolicitudCobroPasarela solicitud) {
        String sufijo = UUID.randomUUID().toString().substring(0, 8);
        if (solicitud.metodo() == MetodoPago.TARJETA) {
            String digitos = solicitud.numeroTarjeta() == null
                    ? ""
                    : solicitud.numeroTarjeta().replaceAll("\\D", "");
            if (digitos.endsWith("0000")) {
                return new ResultadoPasarela(
                        EstadoPago.RECHAZADO,
                        "SIM-TARJ-REJ-" + sufijo,
                        "Puede ser saldo insuficiente o datos incorrectos."
                );
            }
            return new ResultadoPasarela(
                    EstadoPago.APROBADO,
                    "SIM-TARJ-OK-" + sufijo,
                    null
            );
        }

        String banco = solicitud.bancoPse() == null ? "" : solicitud.bancoPse().toLowerCase(Locale.ROOT);
        String prefijo = banco.contains("rechaza")
                ? "SIM-PSE-REJ-"
                : (banco.contains("proceso") || banco.contains("in_process"))
                        ? "SIM-PSE-INPROC-"
                        : "SIM-PSE-OK-";
        return new ResultadoPasarela(
                EstadoPago.PENDIENTE,
                prefijo + sufijo,
                null
        );
    }

    @Override
    public ResultadoPasarela consultarEstado(String refPasarela, OffsetDateTime creadoEn) {
        if (creadoEn != null) {
            long transcurrido = Duration.between(creadoEn, FechaColombia.ahora()).getSeconds();
            if (transcurrido < esperaPseSegundos) {
                boolean enProceso = refPasarela != null && refPasarela.startsWith("SIM-PSE-INPROC-");
                return new ResultadoPasarela(EstadoPago.PENDIENTE, refPasarela, null, null, enProceso);
            }
        }
        if (refPasarela != null && refPasarela.startsWith("SIM-PSE-REJ-")) {
            return new ResultadoPasarela(
                    EstadoPago.RECHAZADO,
                    refPasarela,
                    "Tu banco rechazó el débito."
            );
        }
        return new ResultadoPasarela(EstadoPago.APROBADO, refPasarela, null);
    }

    @Override
    public ResultadoPasarela reembolsar(String refPasarelaOriginal, BigDecimal valor) {
        String sufijo = UUID.randomUUID().toString().substring(0, 8);
        return new ResultadoPasarela(
                EstadoPago.APROBADO,
                "SIM-REF-" + sufijo,
                "Reembolso aprobado por pasarela simulada."
        );
    }
}
