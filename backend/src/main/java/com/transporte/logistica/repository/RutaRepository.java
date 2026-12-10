package com.transporte.logistica.repository;

import com.transporte.logistica.domain.Ruta;
import com.transporte.logistica.domain.Terminal;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RutaRepository extends JpaRepository<Ruta, Integer> {

    @EntityGraph(attributePaths = {"terminalOrigen", "terminalDestino"})
    List<Ruta> findByActivaTrueOrderByIdRutaAsc();

    @EntityGraph(attributePaths = {"terminalOrigen", "terminalDestino"})
    List<Ruta> findAllByOrderByIdRutaAsc();

    @EntityGraph(attributePaths = {"terminalOrigen", "terminalDestino"})
    Optional<Ruta> findWithTerminalsByIdRuta(Integer idRuta);

    Optional<Ruta> findByTerminalOrigenAndTerminalDestino(Terminal origen, Terminal destino);
}
