-- ============================================================================
-- Kamino - Correcciones de integración Backend / Frontend
-- 1. Trigger de máximo 5 pasajeros: solo contar tiquetes activos (RESERVADO, PAGADO)
--    para permitir el reemplazo de sillas en PUT /reservas/:id.
-- 2. Cancelación de compra completa: permitir que múltiples tiquetes cancelados
--    de una misma compra referencien al mismo registro de pago de REEMBOLSO.
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_validar_max_tiquetes_compra()
RETURNS TRIGGER AS $$
DECLARE
    v_cantidad INTEGER;
BEGIN
    IF NEW.estado NOT IN ('RESERVADO', 'PAGADO') THEN
        RETURN NEW;
    END IF;

    SELECT COUNT(*)
      INTO v_cantidad
      FROM tiquete
     WHERE id_compra = NEW.id_compra
       AND estado IN ('RESERVADO', 'PAGADO')
       AND id_tiquete <> COALESCE(NEW.id_tiquete, -1);

    IF v_cantidad >= 5 THEN
        RAISE EXCEPTION 'Una compra no puede incluir más de 5 pasajeros (id_compra=%)', NEW.id_compra;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validar_max_tiquetes_compra ON tiquete;

CREATE TRIGGER trg_validar_max_tiquetes_compra
    BEFORE INSERT OR UPDATE OF id_compra, estado ON tiquete
    FOR EACH ROW
    EXECUTE FUNCTION fn_validar_max_tiquetes_compra();

ALTER TABLE cancelacion
    DROP CONSTRAINT IF EXISTS uq_cancelacion_pago;
