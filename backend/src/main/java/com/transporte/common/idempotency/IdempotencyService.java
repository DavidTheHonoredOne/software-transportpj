package com.transporte.common.idempotency;

import com.transporte.common.FechaColombia;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class IdempotencyService {

    private static final Logger log = LoggerFactory.getLogger(IdempotencyService.class);
    private static final long TTL_HORAS = 24L;

    private final IdempotencyRecordRepository repository;

    public IdempotencyService(IdempotencyRecordRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Optional<IdempotencyRecord> buscarVigente(
            String clave,
            Integer idUsuario,
            String metodo,
            String ruta
    ) {
        Optional<IdempotencyRecord> existente = repository.findByClaveAndIdUsuarioAndMetodoAndRuta(
                clave, idUsuario, metodo, ruta);
        if (existente.isEmpty()) {
            return Optional.empty();
        }
        IdempotencyRecord record = existente.get();
        if (!record.getExpiraEn().isAfter(FechaColombia.ahora())) {
            repository.delete(record);
            repository.flush();
            return Optional.empty();
        }
        return Optional.of(record);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void guardar(
            String clave,
            Integer idUsuario,
            String metodo,
            String ruta,
            String requestHash,
            int statusCode,
            String responseBody
    ) {
        OffsetDateTime ahora = FechaColombia.ahora();
        IdempotencyRecord record = new IdempotencyRecord();
        record.setClave(clave);
        record.setIdUsuario(idUsuario);
        record.setMetodo(metodo);
        record.setRuta(ruta);
        record.setRequestHash(requestHash);
        record.setStatusCode(statusCode);
        record.setResponseBody(responseBody);
        record.setCreadoEn(ahora);
        record.setExpiraEn(ahora.plusHours(TTL_HORAS));

        try {
            repository.saveAndFlush(record);
        } catch (DataIntegrityViolationException ex) {
            // Otra petición concurrente con la misma clave ya persistió el registro.
            log.debug("Colisión concurrente al guardar Idempotency-Key '{}' en {} {}", clave, metodo, ruta);
        }
    }
}
