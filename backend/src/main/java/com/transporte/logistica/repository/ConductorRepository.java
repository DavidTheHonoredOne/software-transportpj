package com.transporte.logistica.repository;

import com.transporte.logistica.domain.Conductor;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ConductorRepository extends JpaRepository<Conductor, Integer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Conductor c WHERE c.idConductor = :idConductor")
    Optional<Conductor> findByIdForUpdate(@Param("idConductor") Integer idConductor);

    List<Conductor> findAllByOrderByIdConductorAsc();

    Optional<Conductor> findByDocumento(String documento);
}
