<div align="center">

<img src="frontend/public/kamino-logo-email.png" alt="Logo de Kamino" width="120" />

# Kamino

**Compra tu tiquete intermunicipal en minutos.**

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.4-6DB33F?logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Java](https://img.shields.io/badge/Java-17-ED8B00?logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/17/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)

### [🚌 Ver la demo → software-transportpj.vercel.app](https://software-transportpj.vercel.app)

</div>

---

## Contenido

- [Qué hace](#qué-hace)
- [Capturas](#capturas)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Frontend](#frontend)
- [Backend](#backend)
- [Pasarela de pagos](#pasarela-de-pagos)
- [Despliegue en la nube](#despliegue-en-la-nube)
- [Pruebas](#pruebas)
- [Flujo de trabajo con Git](#flujo-de-trabajo-con-git)

---

## Qué hace

Kamino es un sistema web para vender y administrar tiquetes de buses intermunicipales.

**Para clientes**

- 🔎 **Buscar viajes** por origen, destino y fecha, con sugerencia del próximo día con viajes.
- 💺 **Elegir sillas** en el mapa del bus (de 1 a 5 pasajeros), apartadas 10 minutos mientras se paga.
- 💳 **Pagar** con tarjeta o PSE (aprobado, rechazado o pendiente).
- 🎫 **Mis tiquetes** con código QR para abordar.
- ↩️ **Cancelar con reembolso** según la anticipación: 90 % (más de 24 h), 50 % (entre 24 h y 2 h) o 0 % (menos de 2 h).

**Para administradores**

- 🗺️ **Rutas**: crear, editar y activar o desactivar.
- 📅 **Viajes**: agenda del día con el estado de cada viaje.
- ➕ **Programar viaje**: asignar bus y conductor sin cruces de horario.
- 🚌 **Buses**: registro, estado (disponible, mantenimiento, inactivo) y próximo viaje.
- 🧑‍✈️ **Conductores**: registro, estado y viajes del día.
- 📊 **Disponibilidad del día**: tablero de buses y conductores libres u ocupados por hora.

---

## Capturas

<!--
  Guardar las capturas en docs/img/ con estos nombres y quitar el comentario de cada <img>:
  - docs/img/inicio.png   → pantalla de inicio con el buscador de viajes
  - docs/img/compra.png   → mapa de sillas o pantalla de pago
  - docs/img/admin.png    → panel de administración (Programar viaje o Buses)
  Ancho recomendado: 1280 px.
-->

| Inicio | Compra | Administración |
| :---: | :---: | :---: |
| <!-- <img src="docs/img/inicio.png" alt="Inicio" width="280" /> --> _Próximamente_ | <!-- <img src="docs/img/compra.png" alt="Compra" width="280" /> --> _Próximamente_ | <!-- <img src="docs/img/admin.png" alt="Administración" width="280" /> --> _Próximamente_ |

---

## Estructura del proyecto

```
Kamino/
├── frontend/   React + Vite + TypeScript (equipo de frontend)
├── backend/    Spring Boot 3.4 + Java 17 + PostgreSQL 16 (API REST)
├── docs/
│   ├── api.md        contrato de la API entre frontend y backend
│   └── mockups.pdf   diseño de cada pantalla
└── README.md
```

El contrato entre equipos es [`docs/api.md`](docs/api.md). Si falta un endpoint o cambia un
campo, se actualiza primero ese archivo y se avisa al otro equipo.

---

## Frontend

### Cómo correrlo

Requisitos: **Node.js 20** o superior.

```bash
cd frontend
npm install
cp .env.example .env     # en PowerShell: Copy-Item .env.example .env
npm run dev
```

Abrir http://localhost:5173.

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo en http://localhost:5173 |
| `npm run lint` | Revisión de código con ESLint |
| `npm run build` | Compila TypeScript y genera `frontend/dist/` |
| `npx playwright test` | Pruebas de punta a punta (ver [Pruebas](#pruebas)) |

### Variables de `frontend/.env`

| Variable | Qué hace |
| --- | --- |
| `VITE_USE_MOCKS` | `true`: usa el backend falso (MSW) dentro del navegador. `false`: usa el backend real. |
| `VITE_RESERVA_MINUTOS` | Minutos que se apartan las sillas mientras se paga. `10` normal; `1` para probar la expiración rápido. |
| `VITE_GOOGLE_CLIENT_ID` | Client ID de Google. Vacío = el botón de Google simula el ingreso. |
| `VITE_API_URL` | Ruta base de la API. Dejar en `/api` en local (en Vercel: `https://software-transportpj.onrender.com/api`). |
| `BACKEND_URL` | Dónde está el backend real (por defecto `http://localhost:8000`). Solo se usa con `VITE_USE_MOCKS=false`. |

> Después de cambiar el `.env` hay que reiniciar `npm run dev`.

### Modo sin backend (MSW)

Con `VITE_USE_MOCKS=true`, **MSW** (Mock Service Worker) intercepta las peticiones **dentro del
navegador**: la pantalla cree que habla con un servidor, pero responde código de
`frontend/src/mocks/`. No hay ningún servidor corriendo aparte.

```mermaid
flowchart LR
    P[Pantalla] --> A[src/api<br/>Axios]
    A --> D{¿VITE_USE_MOCKS?}
    D -- true --> M[MSW en el navegador<br/>src/mocks/handlers]
    M --> B[(Datos de prueba<br/>localStorage)]
    D -- false --> X[Proxy de Vite /api] --> R[Backend real<br/>localhost:8000/api]
```

- Las pantallas **nunca** importan `src/mocks/`: siempre llaman a `src/api/`. Por eso cambiar a
  backend real no toca ninguna pantalla.
- Los datos de prueba se guardan en el `localStorage` del navegador y se regeneran cada día
  (los viajes van de hace 10 días a 14 días adelante). Abajo a la izquierda aparece la barra
  **"Datos de prueba (MSW)"** con el botón **Reiniciar datos**.
- Los mocks respetan `docs/api.md` y simulan las reglas del negocio.

#### Usuarios de prueba

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Cliente | `cliente@kamino.test` | `Cliente123` |
| Administrador | `admin@kamino.test` | `Admin1234` |

"Continuar con Google" (sin Client ID) entra como `google@kamino.test`.

#### Cómo provocar cada flujo alterno

<details>
<summary><b>Ver la tabla completa</b></summary>

| Flujo | Cómo provocarlo |
| --- | --- |
| Credenciales incorrectas | Ingresar con una contraseña equivocada. |
| Correo ya registrado | Crear cuenta con `cliente@kamino.test`. |
| Recuperar contraseña | "¿Olvidaste tu contraseña?" → aparece un **correo simulado** con el enlace. |
| Comprar sin sesión | Buscar un viaje y pulsar "Elegir sillas" sin ingresar → va a login y vuelve al viaje. |
| Viaje agotado | Pamplona → Cúcuta, **4:30 a. m.** (cualquier día). |
| Últimas sillas | Pamplona → Cúcuta, **10:00 a. m.** ("¡Quedan 4!"). |
| Sin viajes ese día | Pamplona → Bucaramanga un **domingo** (sugiere otro día). |
| Silla ocupada (409) | Elegir la **silla 11** en cualquier viaje: siempre la "toma otra persona". |
| Más de 5 pasajeros | Elegir una sexta silla. |
| Pago rechazado | Tarjeta terminada en **0000** (ej. `4111 1111 1111 0000`). Cualquier otra se aprueba. |
| Pago pendiente (PSE) | Pagar con PSE y cualquier banco: queda "Esperando a tu banco" unos segundos y se aprueba. |
| PSE rechazado | Banco **"Banco de pruebas (rechaza)"**. |
| Reserva expirada | Poner `VITE_RESERVA_MINUTOS=1`, reiniciar `npm run dev` y esperar en el pago. |
| Admin sin permiso (403) | Con el cliente, abrir http://localhost:5173/admin. |
| Reembolso 90 % | Mis tiquetes → compra del viaje Pamplona → Cúcuta 6:30 a. m. (en 2 días) → "Cancelar tiquete". |
| Reembolso 50 % | Mis tiquetes → viaje Cúcuta → Pamplona de mañana temprano (sale unas 12 h después de generar los datos). |
| Sin reembolso (0 %) | Mis tiquetes → viaje Pamplona → Cúcuta de hoy (sale 90 min después de generar los datos). Si ya pasó, pulsa **Reiniciar datos**. |
| No cancelable (409) | Una compra de la pestaña Pasados o Cancelados no muestra el botón; la API responde 409 `NO_CANCELABLE`. |
| Cruce de horario (409) | Programar viaje bloquea antes los buses y conductores ocupados; el 409 `CRUCE_BUS` / `CRUCE_CONDUCTOR` aparece si otro administrador ocupa el mismo bus o conductor al mismo tiempo. |
| Bus o conductor con viajes (409) | Buses o Conductores → "Enviar a mantenimiento" o "Desactivar" uno que tenga viajes programados. |

</details>

### Conectar el backend real

1. El backend implementa [`docs/api.md`](docs/api.md) en **http://localhost:8000**, con todas
   las rutas bajo **`/api`**.
2. En `frontend/.env` poner `VITE_USE_MOCKS=false` (y `BACKEND_URL` si usa otro puerto).
3. Reiniciar `npm run dev`. Vite reenvía cada `/api/...` al backend, así que **no hace falta
   configurar CORS** en desarrollo.

---

## Backend

Spring Boot 3.4 + Java 17 + PostgreSQL 16 + Flyway. Detalle del modelo de datos y de las reglas
reforzadas en la base de datos en [`backend/README.md`](backend/README.md).

### Cómo correrlo

Requisitos: **Java 17**, **Maven** y **Docker** (para PostgreSQL).

```bash
cd backend
cp .env.example .env     # opcional; sin él se usan los valores por defecto
docker compose up -d     # PostgreSQL 16: base transportpj, usuario y contraseña postgres
mvn spring-boot:run
```

Flyway aplica las migraciones al arrancar y la API queda en **http://localhost:8000/api**
(healthcheck: `GET /api/health`).

- JSON en camelCase y errores con el formato `{ codigo, mensaje, detalles }` del contrato.
- Autenticación con `Authorization: Bearer <token>`.

---

## Pasarela de pagos

El backend usa por defecto una **pasarela simulada**. Para probar con **Mercado Pago Colombia en
Sandbox** (tarjeta, PSE, consulta de estado y reembolsos) hay que activarla con variables de entorno.

| Variable | Qué hace |
| --- | --- |
| `PASARELA_PROVEEDOR` | `simulada` (por defecto): pasarela simulada. `mercadopago`: Mercado Pago Colombia Sandbox. |
| `MERCADOPAGO_PUBLIC_KEY` | Public Key de credenciales de prueba de Mercado Pago. Sin valor por defecto. |
| `MERCADOPAGO_ACCESS_TOKEN` | Access Token de credenciales de prueba de Mercado Pago. Sin valor por defecto. |
| `MERCADOPAGO_PSE_BANCO_DEFECTO` | Código de institución financiera PSE si el frontend no envía un banco reconocido ni un código numérico. Por defecto `1007` (Bancolombia). |
| `MERCADOPAGO_SANDBOX_PAYER_EMAIL` | Opcional: correo de prueba para `payer.email` en Sandbox y evitar el rechazo `cannot pay to yourself` cuando la app se creó con tu mismo correo. |
| `APP_FRONTEND_URL` | URL pública del frontend (CORS, retorno PSE `${APP_FRONTEND_URL}/pago/respuesta` y enlaces de recuperación). Por defecto `http://localhost:5173` (en Render: `https://software-transportpj.vercel.app`). |

> 🔒 Las credenciales **no se suben al repositorio**. Se definen en un archivo local
> `backend/.env` (ignorado por `.gitignore`; `application.yml` lo carga si existe) o como
> variables de entorno.

Ejemplo de `backend/.env`:

```properties
PASARELA_PROVEEDOR=mercadopago
MERCADOPAGO_PUBLIC_KEY=...
MERCADOPAGO_ACCESS_TOKEN=...
MERCADOPAGO_PSE_BANCO_DEFECTO=1007
MERCADOPAGO_SANDBOX_PAYER_EMAIL=comprador_test_kamino@testuser.com
```

Ejemplo en PowerShell, antes de arrancar el backend:

```powershell
$env:PASARELA_PROVEEDOR = "mercadopago"
$env:MERCADOPAGO_PUBLIC_KEY = "..."
$env:MERCADOPAGO_ACCESS_TOKEN = "..."
```

### Cómo probar con Mercado Pago Sandbox

| Caso | Cómo provocarlo |
| --- | --- |
| Tarjeta aprobada | Cualquier tarjeta de prueba válida de Mercado Pago que no termine en `0000` (el adaptador envía titular `APRO` por defecto). |
| Tarjeta rechazada | Tarjeta terminada en `0000` (envía `OTHE`) o escribir explícitamente `OTHE`, `FUND` o `CONT` como titular. |
| PSE | El backend devuelve estado `pendiente` con `redirectUrl`; el frontend redirige al banco y al volver a `/pago/respuesta` consulta `GET /pagos/:id` hasta obtener confirmación. |
| Reembolso | Al cancelar una compra con reembolso > 0 %, se envía `POST /v1/orders/{id}/refund`; si la pasarela no lo aprueba, se responde `409 REEMBOLSO_NO_DISPONIBLE` y no se liberan las sillas. |

---

## Despliegue en la nube

| Servicio | URL |
| --- | --- |
| Frontend (Vercel) | https://software-transportpj.vercel.app |
| Backend (Render) | https://software-transportpj.onrender.com |
| API base | https://software-transportpj.onrender.com/api |
| Healthcheck público | https://software-transportpj.onrender.com/api/health |
| Base de datos | Neon PostgreSQL (PostgreSQL 16 serverless con `sslmode=require`) |

El frontend se compila con `npm run build` y se publica `frontend/dist/` en Vercel con
`VITE_API_URL=https://software-transportpj.onrender.com/api`. El backend habilita CORS para
el frontend con `APP_FRONTEND_URL=https://software-transportpj.vercel.app`.

### Variables de entorno requeridas (solo nombres, sin secretos)

**Vercel (`frontend/`)**

- `VITE_USE_MOCKS` (`false` en producción)
- `VITE_API_URL` (`https://software-transportpj.onrender.com/api`)
- `VITE_RESERVA_MINUTOS`
- `VITE_GOOGLE_CLIENT_ID`

**Render (`backend/`)**

| Grupo | Variables |
| --- | --- |
| Servidor y base de datos (Neon) | `PORT` (inyectada por Render), `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` (o `SPRING_DATASOURCE_URL`) |
| Seguridad, CORS y OAuth | `JWT_SECRET`, `JWT_EXPIRATION_MS`, `APP_FRONTEND_URL` (`https://software-transportpj.vercel.app`), `CORS_ALLOWED_ORIGINS` (opcional), `GOOGLE_CLIENT_ID` |
| Pasarela de pagos | `PASARELA_PROVEEDOR`, `MERCADOPAGO_PUBLIC_KEY`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PSE_BANCO_DEFECTO`, `MERCADOPAGO_SANDBOX_PAYER_EMAIL` |
| Correo SMTP (ej. Brevo) | `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME` (ejemplo de remitente: `kamino.notificaciones@gmail.com`), `SPRING_MAIL_PASSWORD`, `SPRING_MAIL_SMTP_AUTH`, `SPRING_MAIL_SMTP_STARTTLS_ENABLE` |

---

## Pruebas

Dentro de `frontend/`:

```bash
npm run lint           # ESLint
npm run build          # TypeScript + build de producción
npx playwright test    # pruebas de punta a punta (e2e/)
```

- Las pruebas e2e están en `frontend/e2e/` y corren contra el **backend real** en
  `http://localhost:8000/api`: hay que tenerlo levantado y usar `VITE_USE_MOCKS=false` en
  `frontend/.env`. Playwright arranca `npm run dev` solo si no está corriendo.
- Cubren redirección sin sesión, autenticación, búsqueda de viajes, compra con concurrencia y
  pagos, tiquetes y cancelaciones, administración con roles y resiliencia.
- Reporte HTML: `npx playwright show-report`.

---

## Flujo de trabajo con Git

- No se sube nada directo a `main`: cada cambio va en su rama y entra por pull request.
- Nombres de rama: `feature/<nombre>` y `fix/<nombre>`.
- Commits cortos y claros, con el área: `feat(compra): agrega contador de reserva`.
- Cada equipo trabaja en su carpeta (`frontend/` o `backend/`).
- Nunca se suben archivos `.env` reales; solo los `.env.example`.

---

<div align="center">

**Proyecto universitario — Ingeniería de Software, Universidad de Pamplona**

</div>
