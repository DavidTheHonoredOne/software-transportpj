package com.transporte.reservas.repository;

import com.transporte.reservas.domain.Cancelacion;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CancelacionRepository extends JpaRepository<Cancelacion, Integer> {

    @Query("""
            SELECT c FROM Cancelacion c
            JOIN FETCH c.tiquete t
            JOIN FETCH t.compra comp
            WHERE comp.idCompra = :idCompra
            """)
    List<Cancelacion> findByCompraId(@Param("idCompra") Integer idCompra);

    @Query("""
            SELECT c FROM Cancelacion c
            JOIN FETCH c.tiquete t
            JOIN FETCH t.compra comp
            WHERE comp.idCompra IN :idsCompra
            """)
    List<Cancelacion> findByCompraIdIn(@Param("idsCompra") Collection<Integer> idsCompra);
}
