package com.transporte.reservas.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.transporte.common.FechaColombia;
import com.transporte.logistica.repository.SillaRepository;
import com.transporte.logistica.repository.ViajeRepository;
import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import com.transporte.reservas.repository.CompraRepository;
import com.transporte.reservas.repository.TiqueteRepository;
import jakarta.persistence.EntityManager;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class ExpiracionReservasServiceRefreshTest {

    @Test
    void liberarReservasExpiradasRefrescaEntidadEnCacheL1YNoSobrescribeCompraRecienConfirmada() {
        CompraRepository compraRepo = mock(CompraRepository.class);
        TiqueteRepository tiqueteRepo = mock(TiqueteRepository.class);
        SillaRepository sillaRepo = mock(SillaRepository.class);
        ViajeRepository viajeRepo = mock(ViajeRepository.class);
        List<Object> refrescadas = new ArrayList<>();
        // Proxy dinámico: Mockito inline no puede instrumentar EntityManager/AutoCloseable en JDK 27.
        EntityManager entityManager = (EntityManager) Proxy.newProxyInstance(
                EntityManager.class.getClassLoader(),
                new Class<?>[]{EntityManager.class},
                (proxy, method, args) -> {
                    if ("refresh".equals(method.getName())) {
                        Compra c = (Compra) args[0];
                        refrescadas.add(c);
                        // Recarga el estado CONFIRMADA que otra transacción acaba de confirmar
                        c.setEstado(EstadoCompra.CONFIRMADA);
                        c.setCodigoCompra("TR-000042");
                    }
                    return null;
                });

        ExpiracionReservasService service = new ExpiracionReservasService(
                compraRepo, tiqueteRepo, sillaRepo, viajeRepo
        );
        ReflectionTestUtils.setField(service, "entityManager", entityManager);

        Compra estancadaEnL1 = new Compra();
        estancadaEnL1.setIdCompra(42);
        estancadaEnL1.setEstado(EstadoCompra.PENDIENTE);
        estancadaEnL1.setExpiraEn(FechaColombia.ahora().minusSeconds(5));

        when(compraRepo.findByEstadoAndExpiraEnLessThanEqual(any(), any()))
                .thenReturn(List.of(estancadaEnL1));
        // Simula caché L1 de Hibernate: JPQL FOR UPDATE devuelve la misma instancia gestionada (aún PENDIENTE)
        when(compraRepo.findByIdForUpdate(42)).thenReturn(Optional.of(estancadaEnL1));

        service.liberarReservasExpiradas();

        assertThat(refrescadas).containsExactly(estancadaEnL1);
        assertThat(estancadaEnL1.getEstado()).isEqualTo(EstadoCompra.CONFIRMADA);
        verify(tiqueteRepo, never()).saveAll(any());
        verify(sillaRepo, never()).saveAll(any());
        verify(compraRepo, never()).saveAll(any());
    }
}
