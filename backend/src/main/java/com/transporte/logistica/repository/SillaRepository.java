package com.transporte.logistica.repository;

import com.transporte.logistica.domain.EstadoSilla;
import com.transporte.logistica.domain.Silla;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SillaRepository extends JpaRepository<Silla, Integer> {

    List<Silla> findByViajeIdViajeOrderByNumSillaAsc(Integer idViaje);

    List<Silla> findByViajeIdViajeAndEstadoNotOrderByNumSillaAsc(Integer idViaje, EstadoSilla estado);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            SELECT s FROM Silla s
            WHERE s.viaje.idViaje = :idViaje
              AND s.numSilla IN :numeros
            ORDER BY s.numSilla ASC
            """)
    List<Silla> findByViajeAndNumSillaInForUpdate(
            @Param("idViaje") Integer idViaje,
            @Param("numeros") Collection<Integer> numeros
    );

    long countByViajeIdViajeAndEstado(Integer idViaje, EstadoSilla estado);
}
