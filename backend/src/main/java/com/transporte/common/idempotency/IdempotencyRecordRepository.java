package com.transporte.common.idempotency;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface IdempotencyRecordRepository extends JpaRepository<IdempotencyRecord, Integer> {

    Optional<IdempotencyRecord> findByClaveAndIdUsuarioAndMetodoAndRuta(
            String clave,
            Integer idUsuario,
            String metodo,
            String ruta
    );
}
