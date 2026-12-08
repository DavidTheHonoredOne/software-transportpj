package com.transporte.logistica.repository;

import com.transporte.logistica.domain.Bus;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BusRepository extends JpaRepository<Bus, Integer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Bus b WHERE b.idBus = :idBus")
    Optional<Bus> findByIdForUpdate(@Param("idBus") Integer idBus);

    List<Bus> findAllByOrderByIdBusAsc();

    Optional<Bus> findByNumero(String numero);

    boolean existsByNumeroIgnoreCase(String numero);

    boolean existsByPlacaIgnoreCase(String placa);
}
