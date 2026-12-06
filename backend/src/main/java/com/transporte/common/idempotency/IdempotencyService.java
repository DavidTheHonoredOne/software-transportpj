package com.transporte.common.idempotency;

import com.transporte.common.FechaColombia;
import java.time.OffsetDateTime;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class IdempotencyService {

    private static final Logger log = LoggerFactory.getLogger(IdempotencyService.class);

    static final long LEASE_MINUTOS = 2L;
    static final long TTL_HORAS = 24L;
    static final int TAMANO_LOTE_LIMPIEZA = 500;

    private final IdempotencyRecordRepository repository;

    public IdempotencyService(IdempotencyRecordRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ResultadoReclamo reclamar(
            String clave,
            Integer idUsuario,
            String metodo,
            String ruta,
            String requestHash
    ) {
        OffsetDateTime ahora = FechaColombia.ahora();
        Optional<Long> idInsertado = intentarReclamoAtomico(
                clave, idUsuario, metodo, ruta, requestHash, ahora);
        if (idInsertado.isPresent()) {
            return ResultadoReclamo.reclamada(idInsertado.get());
        }

        Optional<IdempotencyRecord> existenteOpt = repository.findByClaveAndIdUsuarioAndMetodoAndRuta(
                clave, idUsuario, metodo, ruta);
        if (existenteOpt.isEmpty()) {
            // Carrera READ COMMITTED: el hilo ganador falló y borró la fila justo entre INSERT y SELECT.
            return ResultadoReclamo.enProgreso();
        }

        IdempotencyRecord record = existenteOpt.get();
        if (!record.getExpiraEn().isAfter(ahora)) {
            Optional<Long> reintentoInsertado = intentarReclamoAtomico(
                    clave, idUsuario, metodo, ruta, requestHash, FechaColombia.ahora());
            if (reintentoInsertado.isPresent()) {
                return ResultadoReclamo.reclamada(reintentoInsertado.get());
            }
            return ResultadoReclamo.enProgreso();
        }

        if (!record.getRequestHash().equals(requestHash)) {
            return ResultadoReclamo.conflicto();
        }
        if (record.getStatusCode() > 0) {
            return ResultadoReclamo.reproducir(record.getStatusCode(), record.getResponseBody());
        }
        return ResultadoReclamo.enProgreso();
    }

    private Optional<Long> intentarReclamoAtomico(
            String clave,
            Integer idUsuario,
            String metodo,
            String ruta,
            String requestHash,
            OffsetDateTime ahora
    ) {
        repository.eliminarSiExpirado(clave, idUsuario, metodo, ruta, ahora);
        OffsetDateTime leaseExpiraEn = ahora.plusMinutes(LEASE_MINUTOS);
        return repository.insertarEnProgresoSiNoExiste(
                clave, idUsuario, metodo, ruta, requestHash, ahora, leaseExpiraEn);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void completar(
            Long idRecord,
            int statusCode,
            String responseBody
    ) {
        OffsetDateTime expiraFinal = FechaColombia.ahora().plusHours(TTL_HORAS);
        int actualizados = repository.completarRegistro(idRecord, statusCode, responseBody, expiraFinal);
        if (actualizados == 0) {
            log.warn(
                    "Registro de idempotencia idRecord={} no pudo completarse (0 filas afectadas; posible lease vencido o reemplazado, status={}).",
                    idRecord, statusCode
            );
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void liberarEnProgreso(Long idRecord) {
        repository.liberarRegistroEnProgreso(idRecord);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int eliminarLoteExpirados() {
        return repository.eliminarLoteExpirados(FechaColombia.ahora(), TAMANO_LOTE_LIMPIEZA);
    }

    public enum EstadoReclamo {
        RECLAMADA,
        REPRODUCIR,
        CONFLICTO,
        EN_PROGRESO
    }

    public record ResultadoReclamo(
            EstadoReclamo estado,
            Long idRecord,
            int statusCode,
            String responseBody
    ) {
        public static ResultadoReclamo reclamada(Long idRecord) {
            return new ResultadoReclamo(EstadoReclamo.RECLAMADA, idRecord, 0, null);
        }

        public static ResultadoReclamo reproducir(int statusCode, String responseBody) {
            return new ResultadoReclamo(EstadoReclamo.REPRODUCIR, null, statusCode, responseBody);
        }

        public static ResultadoReclamo conflicto() {
            return new ResultadoReclamo(EstadoReclamo.CONFLICTO, null, 0, null);
        }

        public static ResultadoReclamo enProgreso() {
            return new ResultadoReclamo(EstadoReclamo.EN_PROGRESO, null, 0, null);
        }
    }
}
