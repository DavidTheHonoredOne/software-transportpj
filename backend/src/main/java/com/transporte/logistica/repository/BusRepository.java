package com.transporte.logistica.repository;

import com.transporte.logistica.domain.Bus;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BusRepository extends JpaRepository<Bus, Integer> {

    List<Bus> findAllByOrderByIdBusAsc();

    Optional<Bus> findByNumero(String numero);

    boolean existsByNumeroIgnoreCase(String numero);

    boolean existsByPlacaIgnoreCase(String placa);
}
