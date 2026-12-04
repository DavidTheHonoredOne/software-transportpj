package com.transporte.logistica.repository;

import com.transporte.logistica.domain.Conductor;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConductorRepository extends JpaRepository<Conductor, Integer> {

    List<Conductor> findAllByOrderByIdConductorAsc();

    Optional<Conductor> findByDocumento(String documento);
}
