package com.transporte.reservas.repository;

import com.transporte.reservas.domain.EstadoTiquete;
import com.transporte.reservas.domain.Tiquete;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TiqueteRepository extends JpaRepository<Tiquete, Integer> {

    @EntityGraph(attributePaths = {"silla"})
    List<Tiquete> findByCompraIdCompraOrderBySillaNumSillaAsc(Integer idCompra);

    @EntityGraph(attributePaths = {"silla"})
    List<Tiquete> findByCompraIdCompraAndEstadoInOrderBySillaNumSillaAsc(
            Integer idCompra,
            Collection<EstadoTiquete> estados
    );

    @EntityGraph(attributePaths = {"silla"})
    List<Tiquete> findByCompraIdCompraInAndEstadoInOrderBySillaNumSillaAsc(
            Collection<Integer> idsCompra,
            Collection<EstadoTiquete> estados
    );

    Optional<Tiquete> findByCodigo(String codigo);
}
