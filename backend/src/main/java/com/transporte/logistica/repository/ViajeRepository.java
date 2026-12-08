package com.transporte.logistica.repository;

import com.transporte.logistica.domain.EstadoViaje;
import com.transporte.logistica.domain.Viaje;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ViajeRepository extends JpaRepository<Viaje, Integer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT v FROM Viaje v WHERE v.idViaje = :idViaje")
    Optional<Viaje> findByIdForUpdate(@Param("idViaje") Integer idViaje);

    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query("UPDATE Viaje v SET v.sillasLibres = :libres WHERE v.idViaje = :idViaje")
    int actualizarSillasLibres(@Param("idViaje") Integer idViaje, @Param("libres") int libres);

    @Query("""
            SELECT v FROM Viaje v
            JOIN FETCH v.ruta r
            JOIN FETCH r.terminalOrigen
            JOIN FETCH r.terminalDestino
            JOIN FETCH v.bus
            JOIN FETCH v.conductor
            WHERE v.idViaje = :idViaje
            """)
    Optional<Viaje> findDetalleById(@Param("idViaje") Integer idViaje);

    @Query("""
            SELECT v FROM Viaje v
            JOIN FETCH v.ruta r
            JOIN FETCH r.terminalOrigen
            JOIN FETCH r.terminalDestino
            JOIN FETCH v.bus
            JOIN FETCH v.conductor
            WHERE v.estado <> :estadoCancelado
              AND v.fechaSalida >= :desde
              AND v.fechaSalida < :hasta
            ORDER BY v.fechaSalida ASC
            """)
    List<Viaje> findActivosEnRango(
            @Param("desde") OffsetDateTime desde,
            @Param("hasta") OffsetDateTime hasta,
            @Param("estadoCancelado") EstadoViaje estadoCancelado
    );

    @Query("""
            SELECT v FROM Viaje v
            JOIN FETCH v.ruta r
            JOIN FETCH r.terminalOrigen
            JOIN FETCH r.terminalDestino
            JOIN FETCH v.bus
            JOIN FETCH v.conductor
            WHERE r.activa = true
              AND v.estado <> :estadoCancelado
              AND v.fechaSalida >= :desde
              AND v.fechaSalida < :hasta
            ORDER BY v.fechaSalida ASC
            """)
    List<Viaje> findDisponiblesEnRango(
            @Param("desde") OffsetDateTime desde,
            @Param("hasta") OffsetDateTime hasta,
            @Param("estadoCancelado") EstadoViaje estadoCancelado
    );

    @Query("""
            SELECT v FROM Viaje v
            JOIN FETCH v.bus
            JOIN FETCH v.conductor
            WHERE v.estado <> :estadoCancelado
              AND v.fechaSalida < :llegada
              AND v.fechaLlegada > :salida
            ORDER BY v.fechaSalida ASC
            """)
    List<Viaje> findSolapados(
            @Param("salida") OffsetDateTime salida,
            @Param("llegada") OffsetDateTime llegada,
            @Param("estadoCancelado") EstadoViaje estadoCancelado
    );

    @Query("""
            SELECT v FROM Viaje v
            WHERE v.bus.idBus = :idBus
              AND v.estado <> :estadoCancelado
              AND v.fechaSalida < :llegada
              AND v.fechaLlegada > :salida
            ORDER BY v.fechaSalida ASC
            """)
    List<Viaje> findSolapadosPorBus(
            @Param("idBus") Integer idBus,
            @Param("salida") OffsetDateTime salida,
            @Param("llegada") OffsetDateTime llegada,
            @Param("estadoCancelado") EstadoViaje estadoCancelado
    );

    @Query("""
            SELECT v FROM Viaje v
            WHERE v.conductor.idConductor = :idConductor
              AND v.estado <> :estadoCancelado
              AND v.fechaSalida < :llegada
              AND v.fechaLlegada > :salida
            ORDER BY v.fechaSalida ASC
            """)
    List<Viaje> findSolapadosPorConductor(
            @Param("idConductor") Integer idConductor,
            @Param("salida") OffsetDateTime salida,
            @Param("llegada") OffsetDateTime llegada,
            @Param("estadoCancelado") EstadoViaje estadoCancelado
    );

    @Query("""
            SELECT v FROM Viaje v
            JOIN FETCH v.bus
            JOIN FETCH v.conductor
            WHERE v.estado <> :estadoCancelado
              AND v.fechaSalida <= :ahora
              AND v.fechaLlegada > :ahora
            """)
    List<Viaje> findEnCursoEnInstante(
            @Param("ahora") OffsetDateTime ahora,
            @Param("estadoCancelado") EstadoViaje estadoCancelado
    );

    @Query("""
            SELECT v FROM Viaje v
            JOIN FETCH v.ruta
            WHERE v.bus.idBus = :idBus
              AND v.estado <> :estadoCancelado
            ORDER BY v.fechaSalida ASC
            """)
    List<Viaje> findNoCanceladosPorBusConRuta(
            @Param("idBus") Integer idBus,
            @Param("estadoCancelado") EstadoViaje estadoCancelado
    );

    @Query("""
            SELECT v FROM Viaje v
            JOIN FETCH v.ruta
            WHERE v.conductor.idConductor = :idConductor
              AND v.estado <> :estadoCancelado
            ORDER BY v.fechaSalida ASC
            """)
    List<Viaje> findNoCanceladosPorConductorConRuta(
            @Param("idConductor") Integer idConductor,
            @Param("estadoCancelado") EstadoViaje estadoCancelado
    );

    boolean existsByRutaIdRutaAndFechaSalida(Integer idRuta, OffsetDateTime fechaSalida);
}
