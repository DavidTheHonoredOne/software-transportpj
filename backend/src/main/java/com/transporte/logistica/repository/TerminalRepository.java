package com.transporte.logistica.repository;

import com.transporte.logistica.domain.Terminal;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TerminalRepository extends JpaRepository<Terminal, Integer> {

    Optional<Terminal> findFirstByCiudadIgnoreCase(String ciudad);
}
