# Backend – Kamino (Spring Boot + PostgreSQL)

Backend del sistema web para una empresa de transporte intermunicipal de pasajeros, construido con **Spring Boot 3.4**, **Java 17**, **PostgreSQL** y **Flyway**.

## Contrato con el frontend

Implementa [`../docs/api.md`](../docs/api.md):

- Servidor local en **http://localhost:8000** (producción en Render: **https://software-transportpj.onrender.com**)
- Todas las rutas bajo **`/api`** (ej. local `POST http://localhost:8000/api/auth/login`, nube `https://software-transportpj.onrender.com/api/auth/login`)
- Healthcheck público sin autenticación: **`GET /api/health`** (`https://software-transportpj.onrender.com/api/health`)
- JSON en camelCase, errores con el formato `{ codigo, mensaje, detalles }` del contrato
- Autenticación con `Authorization: Bearer <token>`

Para probar con el frontend real, en `frontend/.env` poner `VITE_USE_MOCKS=false` (ver el README de la raíz).

## Sprint 1: Base de datos PostgreSQL y modelo de dominio

### Estructura del backend
- `src/main/resources/db/migration/V1__init_schema.sql`: Migración inicial de Flyway con las 12 tablas, restricciones `CHECK`, índices y triggers alineados con el diagrama de clases y `docs/api.md`.
- `src/main/java/com/transporte/*/domain/`: Entidades JPA y enumeraciones validadas con `hibernate.ddl-auto=validate`.
- `docs/seed_dev.sql`: Datos de prueba opcionales para entorno local.
- `docker-compose.yml`: Contenedor PostgreSQL 16 listo para desarrollo local.

### Tablas y subsistemas
1. **Usuarios** (`com.transporte.usuarios.domain`)
   - `usuario`: registro, login tradicional/Google, roles (`CLIENTE`, `ADMIN`) y tipo de documento (`CC`, `CE`, `TI`, `PA`).
   - `token_recuperacion`: enlaces temporales de recuperación de contraseña.
2. **Despachos y Logística** (`com.transporte.logistica.domain`)
   - `terminal`, `ruta`, `bus`, `conductor`, `viaje`, `silla`.
3. **Reservaciones y Ventas** (`com.transporte.reservas.domain`)
   - `compra`, `tiquete`, `cancelacion`.
4. **Pagos** (`com.transporte.pagos.domain`)
   - `pago` (la pasarela externa se modela mediante un adaptador en la capa de servicios).

### Reglas de negocio reforzadas en PostgreSQL
- Valores monetarios y horas con precisión exacta (`NUMERIC(12,2)` y `NUMERIC(8,2)`), fechas con zona horaria (`TIMESTAMPTZ`).
- Origen y destino de una `ruta` deben ser distintos y únicos por par (`chk_ruta_origen_destino_distintos`, `uq_ruta_origen_destino`).
- Un `bus` o `conductor` no puede tener dos viajes activos con horarios superpuestos (`excl_viaje_bus_horario`, `excl_viaje_conductor_horario` usando `btree_gist`).
- Una `silla` solo puede tener un tiquete activo (`RESERVADO` o `PAGADO`) al mismo tiempo (`uq_tiquete_silla_activo`).
- Límite máximo de 5 pasajeros/tiquetes por compra (`trg_validar_max_tiquetes_compra`).
- Métodos de pago permitidos: `TARJETA` y `PSE`.
- Porcentaje de reembolso en `cancelacion` validado según horas de anticipación (`> 24h` = 90%, `2h..24h` = 50%, `< 2h` = 0%).

## Cómo ejecutar localmente

1. Copia `.env.example` a `.env` (o usa las variables por defecto) y asegúrate de tener PostgreSQL 16 corriendo con la base `transportpj`, usuario `postgres` y contraseña `postgres` (`docker compose up -d` en esta carpeta).
2. Ejecuta:
   ```bash
   mvn spring-boot:run
   ```
   Flyway aplicará las migraciones automáticamente y Hibernate validará todas las entidades en **http://localhost:8000/api**.

## Despliegue en la nube (Render + Neon PostgreSQL)

- **Backend (Render):** https://software-transportpj.onrender.com
- **API Base:** https://software-transportpj.onrender.com/api
- **Healthcheck:** https://software-transportpj.onrender.com/api/health
- **Frontend permitido en CORS (`APP_FRONTEND_URL`):** https://software-transportpj.vercel.app
- **Imagen Docker:** `backend/Dockerfile` multi-stage (`maven:3.9-eclipse-temurin-17` -> `eclipse-temurin:17-jre-alpine` con `-XX:MaxRAMPercentage=75.0`).

Variables de entorno requeridas en Render (definir valores en el panel de Render, nunca en Git):
- `PORT` (inyectada automáticamente por Render)
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (o `SPRING_DATASOURCE_URL` hacia Neon PostgreSQL con `sslmode=require`)
- `JWT_SECRET`, `JWT_EXPIRATION_MS`
- `APP_FRONTEND_URL` (`https://software-transportpj.vercel.app`) y opcionalmente `CORS_ALLOWED_ORIGINS`
- `GOOGLE_CLIENT_ID`
- `PASARELA_PROVEEDOR`, `MERCADOPAGO_PUBLIC_KEY`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PSE_BANCO_DEFECTO`, `MERCADOPAGO_SANDBOX_PAYER_EMAIL`
- `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME` (ejemplo de correo remitente: `kamino.notificaciones@gmail.com`), `SPRING_MAIL_PASSWORD`, `SPRING_MAIL_SMTP_AUTH`, `SPRING_MAIL_SMTP_STARTTLS_ENABLE`
