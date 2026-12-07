package com.transporte.reservas.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transporte.common.ApiException;
import com.transporte.common.FechaColombia;
import com.transporte.logistica.domain.Viaje;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.MetodoPago;
import com.transporte.pagos.domain.Pago;
import com.transporte.pagos.domain.TipoPago;
import com.transporte.pagos.gateway.AdaptadorPasarela;
import com.transporte.pagos.gateway.ResultadoPasarela;
import com.transporte.pagos.repository.PagoRepository;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.domain.EstadoTiquete;
import com.transporte.reservas.repository.CancelacionRepository;
import com.transporte.reservas.repository.CompraRepository;
import com.transporte.reservas.repository.TiqueteRepository;
import com.transporte.usuarios.domain.RolUsuario;
import com.transporte.usuarios.domain.Usuario;
import com.transporte.usuarios.security.UsuarioAutenticado;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class CompraServiceReembolsoGuardTest {

    @Test
    void cancelarCompraAbortaCon409SiReembolsoNoEsAprobadoYSinLiberarSillas() {
        CompraRepository compraRepo = mock(CompraRepository.class);
        TiqueteRepository tiqueteRepo = mock(TiqueteRepository.class);
        CancelacionRepository cancelacionRepo = mock(CancelacionRepository.class);
        SillaRepository sillaRepo = mock(SillaRepository.class);
        PagoRepository pagoRepo = mock(PagoRepository.class);
        AdaptadorPasarela pasarela = mock(AdaptadorPasarela.class);

        CompraService service = new CompraService(
                compraRepo, tiqueteRepo, cancelacionRepo, sillaRepo, pagoRepo, pasarela, null
        );

        Usuario usuario = new Usuario();
        usuario.setIdUsuario(10);
        Viaje viaje = new Viaje();
        viaje.setIdViaje(5);
        viaje.setFechaSalida(FechaColombia.ahora().plusHours(48));

        Compra compra = new Compra();
        compra.setIdCompra(99);
        compra.setCodigoCompra("TR-000099");
        compra.setUsuario(usuario);
        compra.setViaje(viaje);
        compra.setEstado(EstadoCompra.CONFIRMADA);
        compra.setTotal(new BigDecimal("50000.00"));

        Pago cobro = new Pago();
        cobro.setMetodo(MetodoPago.TARJETA);
        cobro.setRefPasarela("MP-12345");

        when(compraRepo.findByCodigoCompraForUpdate("TR-000099")).thenReturn(Optional.of(compra));
        when(tiqueteRepo.findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(99, List.of(EstadoTiquete.PAGADO)))
                .thenReturn(List.of());
        when(pagoRepo.findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
                99, TipoPago.COBRO, EstadoPago.APROBADO)).thenReturn(Optional.of(cobro));
        when(pasarela.reembolsar(any(), any()))
                .thenReturn(new ResultadoPasarela(EstadoPago.RECHAZADO, "MP-12345", "rechazado"));

        UsuarioAutenticado auth = new UsuarioAutenticado(10, "cliente@kamino.test", RolUsuario.CLIENTE);

        assertThatThrownBy(() -> service.cancelarCompra("TR-000099", auth))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> {
                    ApiException api = (ApiException) ex;
                    assertThat(api.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(api.getCodigo()).isEqualTo("REEMBOLSO_NO_DISPONIBLE");
                });

        verify(pagoRepo, never()).saveAndFlush(any());
        verify(sillaRepo, never()).saveAll(any());
        verify(compraRepo, never()).saveAndFlush(any());
        assertThat(compra.getEstado()).isEqualTo(EstadoCompra.CONFIRMADA);
    }
}
