package com.transporte.pagos.gateway;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.transporte.common.ApiException;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class PayuSandboxAdapterTest {

    private PayuSandboxAdapter adaptador;

    @BeforeEach
    void preparar() {
        adaptador = new PayuSandboxAdapter(
                new ObjectMapper(),
                "api-key-prueba",
                "api-login-prueba",
                "508029",
                "512321",
                "http://localhost:5173/pago/respuesta",
                "1022"
        );
    }

    @Test
    void reembolsarSinReferenciaLanzaReembolsoNoDisponible() {
        assertThatThrownBy(() -> adaptador.reembolsar("  ", new BigDecimal("10000")))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void reembolsarConReferenciaNulaLanzaReembolsoNoDisponible() {
        assertThatThrownBy(() -> adaptador.reembolsar(null, new BigDecimal("10000")))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void reembolsarConValorCeroLanzaReembolsoNoDisponible() {
        assertThatThrownBy(() -> adaptador.reembolsar("TRANSP-1-123", BigDecimal.ZERO))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void reembolsarConValorNegativoLanzaReembolsoNoDisponible() {
        assertThatThrownBy(() -> adaptador.reembolsar("TRANSP-1-123", new BigDecimal("-5")))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void reembolsarConValorNuloLanzaReembolsoNoDisponible() {
        assertThatThrownBy(() -> adaptador.reembolsar("TRANSP-1-123", null))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void resultadoPasarelaConstructorViejoDejaRedirectUrlNula() {
        ResultadoPasarela r = new ResultadoPasarela(EstadoPago.APROBADO, "REF-1", null);

        assertThat(r.estado()).isEqualTo(EstadoPago.APROBADO);
        assertThat(r.referencia()).isEqualTo("REF-1");
        assertThat(r.mensaje()).isNull();
        assertThat(r.redirectUrl()).isNull();
    }

    @Test
    void resultadoPasarelaConservaRedirectUrlCuandoSeEnvia() {
        ResultadoPasarela r = new ResultadoPasarela(
                EstadoPago.PENDIENTE, "REF-2", null, "https://banco.test/pse");

        assertThat(r.redirectUrl()).isEqualTo("https://banco.test/pse");
    }

    @Test
    void solicitudCobroConstructorViejoDejaCamposNuevosNulos() {
        SolicitudCobroPasarela s = new SolicitudCobroPasarela(
                7, MetodoPago.TARJETA, new BigDecimal("50000"),
                "4111111111111111", null, null);

        assertThat(s.idCompra()).isEqualTo(7);
        assertThat(s.numeroTarjeta()).isEqualTo("4111111111111111");
        assertThat(s.correo()).isNull();
        assertThat(s.cvv()).isNull();
        assertThat(s.vencimientoTarjeta()).isNull();
        assertThat(s.cuotas()).isNull();
    }
}