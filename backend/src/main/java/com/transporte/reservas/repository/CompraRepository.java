package com.transporte.reservas.repository;

import com.transporte.reservas.domain.Compra;
import com.transporte.reservas.domain.EstadoCompra;
import jakarta.persistence.LockModeType;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CompraRepository extends JpaRepository<Compra, Integer> {

    Optional<Compra> findByCodigoCompra(String codigoCompra);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Compra c WHERE c.codigoCompra = :codigoCompra")
    Optional<Compra> findByCodigoCompraForUpdate(@Param("codigoCompra") String codigoCompra);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Compra c WHERE c.idCompra = :idCompra")
    Optional<Compra> findByIdForUpdate(@Param("idCompra") Integer idCompra);

    @Query("""
            SELECT c FROM Compra c
            JOIN FETCH c.usuario
            JOIN FETCH c.viaje v
            JOIN FETCH v.ruta r
            JOIN FETCH r.terminalOrigen
            JOIN FETCH r.terminalDestino
            JOIN FETCH v.bus
            JOIN FETCH v.conductor
            WHERE c.idCompra = :idCompra
            """)
    Optional<Compra> findDetalleByIdCompra(@Param("idCompra") Integer idCompra);

    @Query("""
            SELECT c FROM Compra c
            JOIN FETCH c.usuario
            JOIN FETCH c.viaje v
            JOIN FETCH v.ruta r
            JOIN FETCH r.terminalOrigen
            JOIN FETCH r.terminalDestino
            JOIN FETCH v.bus
            JOIN FETCH v.conductor
            WHERE c.codigoCompra = :codigoCompra
            """)
    Optional<Compra> findDetalleByCodigoCompra(@Param("codigoCompra") String codigoCompra);

    @Query("""
            SELECT c FROM Compra c
            JOIN FETCH c.usuario
            JOIN FETCH c.viaje v
            JOIN FETCH v.ruta r
            JOIN FETCH r.terminalOrigen
            JOIN FETCH r.terminalDestino
            JOIN FETCH v.bus
            JOIN FETCH v.conductor
            WHERE c.usuario.idUsuario = :idUsuario
              AND c.estado = :estado
            """)
    List<Compra> findDetalleByUsuarioAndEstado(
            @Param("idUsuario") Integer idUsuario,
            @Param("estado") EstadoCompra estado
    );

    List<Compra> findByEstadoAndExpiraEnLessThanEqual(EstadoCompra estado, OffsetDateTime ahora);

    List<Compra> findByViajeIdViajeAndEstadoAndExpiraEnLessThanEqual(
            Integer idViaje,
            EstadoCompra estado,
            OffsetDateTime ahora
    );

    List<Compra> findByUsuarioIdUsuarioAndEstado(Integer idUsuario, EstadoCompra estado);
}
