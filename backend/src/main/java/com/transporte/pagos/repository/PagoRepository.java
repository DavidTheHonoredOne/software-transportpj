package com.transporte.pagos.repository;

import com.transporte.pagos.domain.EstadoPago;
import com.transporte.pagos.domain.Pago;
import com.transporte.pagos.domain.TipoPago;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PagoRepository extends JpaRepository<Pago, Integer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Pago p WHERE p.idPago = :idPago")
    Optional<Pago> findByIdForUpdate(@Param("idPago") Integer idPago);

    @Query("""
            SELECT p FROM Pago p
            JOIN FETCH p.compra c
            JOIN FETCH c.usuario
            JOIN FETCH c.viaje v
            JOIN FETCH v.ruta r
            JOIN FETCH r.terminalOrigen
            JOIN FETCH r.terminalDestino
            JOIN FETCH v.bus
            WHERE p.idPago = :idPago
            """)
    Optional<Pago> findDetalleByIdPago(@Param("idPago") Integer idPago);

    @Query("""
            SELECT p FROM Pago p
            JOIN FETCH p.compra c
            JOIN FETCH c.usuario u
            JOIN FETCH c.viaje v
            JOIN FETCH v.ruta r
            JOIN FETCH r.terminalOrigen
            JOIN FETCH r.terminalDestino
            JOIN FETCH v.bus
            WHERE u.idUsuario = :idUsuario
              AND p.tipo = :tipo
              AND p.estado = :estado
            ORDER BY p.fechaHora DESC
            """)
    List<Pago> findDetalleByUsuarioAndTipoAndEstado(
            @Param("idUsuario") Integer idUsuario,
            @Param("tipo") TipoPago tipo,
            @Param("estado") EstadoPago estado
    );

    Optional<Pago> findFirstByCompraIdCompraAndTipoAndEstadoOrderByFechaHoraDesc(
            Integer idCompra,
            TipoPago tipo,
            EstadoPago estado
    );

    List<Pago> findByCompraIdCompraInAndTipoAndEstado(
            Collection<Integer> idsCompra,
            TipoPago tipo,
            EstadoPago estado
    );
}
