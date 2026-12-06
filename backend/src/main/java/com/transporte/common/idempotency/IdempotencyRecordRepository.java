package com.transporte.common.idempotency;

import java.time.OffsetDateTime;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface IdempotencyRecordRepository extends JpaRepository<IdempotencyRecord, Integer> {

    Optional<IdempotencyRecord> findByClaveAndIdUsuarioAndMetodoAndRuta(
            String clave,
            Integer idUsuario,
            String metodo,
            String ruta
    );

    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query(value = """
            DELETE FROM idempotency_record
            WHERE clave = :clave
              AND id_usuario = :idUsuario
              AND metodo = :metodo
              AND ruta = :ruta
              AND expira_en <= :ahora
            """, nativeQuery = true)
    int eliminarSiExpirado(
            @Param("clave") String clave,
            @Param("idUsuario") Integer idUsuario,
            @Param("metodo") String metodo,
            @Param("ruta") String ruta,
            @Param("ahora") OffsetDateTime ahora
    );

    @Query(value = """
            INSERT INTO idempotency_record
                (clave, id_usuario, metodo, ruta, request_hash, status_code, response_body, creado_en, expira_en)
            VALUES
                (:clave, :idUsuario, :metodo, :ruta, :requestHash, 0, '', :creadoEn, :expiraEn)
            ON CONFLICT (clave, id_usuario, metodo, ruta) DO NOTHING
            RETURNING id_record
            """, nativeQuery = true)
    Optional<Long> insertarEnProgresoSiNoExiste(
            @Param("clave") String clave,
            @Param("idUsuario") Integer idUsuario,
            @Param("metodo") String metodo,
            @Param("ruta") String ruta,
            @Param("requestHash") String requestHash,
            @Param("creadoEn") OffsetDateTime creadoEn,
            @Param("expiraEn") OffsetDateTime expiraEn
    );

    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query(value = """
            UPDATE idempotency_record
            SET status_code = :statusCode,
                response_body = :responseBody,
                expira_en = :expiraEn
            WHERE id_record = :idRecord
              AND status_code = 0
            """, nativeQuery = true)
    int completarRegistro(
            @Param("idRecord") Long idRecord,
            @Param("statusCode") int statusCode,
            @Param("responseBody") String responseBody,
            @Param("expiraEn") OffsetDateTime expiraEn
    );

    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query(value = """
            DELETE FROM idempotency_record
            WHERE id_record = :idRecord
              AND status_code = 0
            """, nativeQuery = true)
    int liberarRegistroEnProgreso(@Param("idRecord") Long idRecord);

    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query(value = """
            DELETE FROM idempotency_record
            WHERE id_record IN (
                SELECT id_record
                FROM idempotency_record
                WHERE expira_en <= :ahora
                ORDER BY id_record
                LIMIT :limite
                FOR UPDATE SKIP LOCKED
            )
            """, nativeQuery = true)
    int eliminarLoteExpirados(
            @Param("ahora") OffsetDateTime ahora,
            @Param("limite") int limite
    );
}
