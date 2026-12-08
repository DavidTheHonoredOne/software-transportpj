-- ============================================================================
-- Kamino - Persistencia de URL de pasarela en pagos pendientes (PSE Checkout Pro)
-- Permite retomar el enlace de Mercado Pago tras cerrar la pestaña o cambiar de sesión.
-- ============================================================================

ALTER TABLE pago
    ADD COLUMN IF NOT EXISTS url_pasarela VARCHAR(2048);
