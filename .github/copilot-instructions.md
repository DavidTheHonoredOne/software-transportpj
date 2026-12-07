# Reglas de Ingeniería — Kamino

Aplica estas reglas en toda implementación, PR y revisión de código del repositorio:

1. **Principio KISS sobre sobre-ingeniería:** resuelve defectos con primitivas estándar de PostgreSQL 16, Spring Boot 3.4 y Hibernate 6. No agregues dependencias nuevas, patrones distribuidos innecesarios ni sobre-ingeniería bancaria fuera del alcance de `docs/api.md`.
2. **Lectura acotada de HTTP (anti-OOM):** nunca uses `InputStream.readAllBytes()` sobre peticiones entrantes. Valida `Content-Length` y lee en bloques acotados (límite 64 KB -> `413 CARGA_DEMASIADO_GRANDE`), verificando ruta, autenticación y cabeceras antes de leer el cuerpo.
3. **Prohibido `catch` de integridad dentro de `@Transactional`:** nunca captures `DataIntegrityViolationException` o `PersistenceException` esperando continuar o hacer commit (envenena la transacción con `rollback-only`). Usa SQL atómico `INSERT ... ON CONFLICT DO NOTHING` y transacciones `REQUIRES_NEW` limpias.
4. **Idempotencia segura:** reclama con *lease* corto (`status_code = 0`, 2 min) y amplía TTL (24 h) solo al completar respuestas cacheables (`2xx`/`4xx`, excluyendo `401`, `403`, `429` y `5xx`). Maneja carreras `READ COMMITTED` devolviendo `409 IDEMPOTENCIA_EN_PROGRESO` con `Retry-After: 1` (nunca `500`), garantiza `copyBodyToResponse()` en `finally` y limpia registros expirados por lotes.
5. **Contadores derivados bajo `FOR UPDATE`:** nunca confíes únicamente en *dirty-checking* de Hibernate cuando la entidad ya pueda estar en caché L1 (`viaje.sillas_libres`). Adquiere `FOR UPDATE`, ejecuta `flush()` previo al conteo, aplica `@Modifying(flushAutomatically = true, clearAutomatically = false)` y actualiza el valor en memoria. Nunca uses `clearAutomatically = true` en transacciones con entidades gestionadas activas.
6. **Sin auto-invocación `@Transactional`:** separa `@Scheduled` y coordinadores de transacción en beans independientes para que siempre pasen por el proxy de Spring.
7. **Timeouts obligatorios en I/O externo:** toda llamada externa (SMTP, pasarela, verificación Google) debe declarar timeouts explícitos de conexión y lectura.
8. **Migraciones y contratos inmutables:** no modifiques migraciones Flyway ya fusionadas en `develop` ni rompas el contrato JSON de `docs/api.md`.
