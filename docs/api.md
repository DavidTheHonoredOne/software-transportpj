# Contrato de API – Transporte intermunicipal

Propuesta del frontend para acordar con el equipo de backend. Los tipos de TypeScript
equivalentes están en `src/types/`. Mientras el backend no exista, `src/mocks/` implementa
este contrato con MSW (`VITE_USE_MOCKS=true`).

## Convenciones

- **URL base:** `/api` en desarrollo local (`http://localhost:8000/api`) y `https://software-transportpj.onrender.com/api` en producción en Render (configurable en el frontend con `VITE_API_URL`).
- **Healthcheck público:** `GET /health` devuelve `200 OK` con `{ "status": "ok" }` sin autenticación (en nube: `https://software-transportpj.onrender.com/api/health`).
- **Formato:** JSON en UTF-8. Los nombres de los campos van en español y en camelCase.
- **Fechas:** ISO 8601 con zona horaria de Colombia, por ejemplo `2026-12-02T06:30:00-05:00`.
  Las fechas sin hora usan el formato `YYYY-MM-DD`.
- **Dinero:** pesos colombianos (COP) en números enteros, sin decimales. Ejemplo: `35000`.
- **Autenticación:** encabezado `Authorization: Bearer <token>`. El token se obtiene al ingresar.
- **Roles:** `cliente` o `admin`.

### Formato de error

Toda respuesta 4xx o 5xx trae este cuerpo:

```json
{ "codigo": "SILLA_OCUPADA", "mensaje": "La silla 11 ya la tomó otra persona.", "detalles": {} }
```

| HTTP | `codigo` | Cuándo |
|------|----------|--------|
| 400 | `DATOS_INVALIDOS` | El cuerpo no pasa la validación. `detalles` trae `{ campo: mensaje }`. |
| 401 | `NO_AUTENTICADO` | Falta el token o el token no es válido. |
| 401 | `CREDENCIALES_INVALIDAS` | El correo o la contraseña no coinciden. |
| 403 | `SIN_PERMISO` | El usuario no tiene el rol necesario. |
| 404 | `NO_ENCONTRADO` | El recurso no existe. |
| 409 | `CORREO_REGISTRADO` | Ya existe una cuenta con ese correo. |
| 409 | `SILLA_OCUPADA` | Alguna silla ya no está libre. `detalles: { sillas: number[] }`. |
| 409 | `CRUCE_BUS` / `CRUCE_CONDUCTOR` | Cruce de horario al programar. Ver `POST /admin/viajes`. |
| 409 | `NO_CANCELABLE` | La compra ya salió o ya estaba cancelada. |
| 409 | `PAGO_PENDIENTE` | Ya existe un pago en proceso para esta reserva. `detalles` incluye `{ codigoCompra, idPago, metodo: 'PSE' \| 'TARJETA', urlPasarela?, expiraEn, total }`. |
| 409 | `PAGO_EN_PROCESO_BANCARIO` | El banco ya está procesando el débito; no se cancela a ciegas y debe verificarse en unos segundos. |
| 409 | `REEMBOLSO_NO_DISPONIBLE` | La pasarela no aprobó el reembolso; la compra sigue activa y sus sillas no se liberan. |
| 409 | `RUTA_DUPLICADA` / `BUS_DUPLICADO` | Ya existe una ruta con ese origen y destino, o un bus con ese número. |
| 409 | `BUS_EN_RUTA` / `CONDUCTOR_EN_RUTA` | No se puede cambiar el estado: tiene un viaje rodando ahora. |
| 409 | `BUS_CON_VIAJES_PROGRAMADOS` / `CONDUCTOR_CON_VIAJES_PROGRAMADOS` | No se puede cambiar el estado: tiene viajes que aún no salen. |
| 410 | `RESERVA_EXPIRADA` | La reserva venció y las sillas se liberaron. |
| 410 | `ENLACE_VENCIDO` | El enlace para recuperar la contraseña venció o ya se usó. |

---

## 1. Autenticación

### `POST /auth/login`
- **Recibe:** `{ correo: string, contrasena: string }`
- **Devuelve 200:** `SesionRespuesta` = `{ token: string, usuario: Usuario }`
- **Errores:** 400, 401 `CREDENCIALES_INVALIDAS`

### `POST /auth/registro`
- **Recibe:** `RegistroDatos`
  ```ts
  { nombres, apellidos, tipoDocumento: 'CC'|'CE'|'TI'|'PA', numeroDocumento,
    correo, celular, contrasena, aceptaTerminos: true }
  ```
  Reglas de la contraseña: mínimo 8 caracteres, al menos una mayúscula y al menos un número.
- **Devuelve 201:** `SesionRespuesta`. El usuario queda con sesión iniciada.
- **Errores:** 400, 409 `CORREO_REGISTRADO`

### `POST /auth/google`
- **Recibe:** `{ credencial: string }`, el ID token que entrega Google Identity Services.
- **Devuelve 200:** `SesionRespuesta`. Si la cuenta no existía, se crea con rol `cliente`.
- **Errores:** 401 `CREDENCIALES_INVALIDAS`

### `GET /auth/yo` 🔒
- **Devuelve 200:** `Usuario`
- **Errores:** 401

### `POST /auth/recuperar`
- **Recibe:** `{ correo: string }`
- **Devuelve 202:** `{ correoEnmascarado: string, venceEnMinutos: number }`. Responde 202 aunque
  el correo no exista, para no revelar qué correos están registrados.
  El correo enviado trae un enlace a `/recuperar?token=<token>`.

### `POST /auth/restablecer`
- **Recibe:** `{ token: string, contrasena: string }`
- **Devuelve 200:** `SesionRespuesta`
- **Errores:** 400, 410 `ENLACE_VENCIDO`

```ts
Usuario = { id: string, nombres: string, apellidos: string, correo: string,
            tipoDocumento: TipoDocumento, numeroDocumento: string, celular: string,
            rol: 'cliente' | 'admin' }
```

---

## 2. Consulta de viajes (pública)

### `GET /ciudades`
- **Devuelve 200:** `string[]`. Ciudades con al menos una ruta activa.

### `GET /rutas`
- **Devuelve 200:** `Ruta[]`. Solo las rutas activas. Se usa para "Rutas frecuentes".

### `GET /viajes?origen=&destino=&fecha=YYYY-MM-DD`
- **Devuelve 200:** `ViajeResumen[]`, ordenado por hora de salida. Incluye los viajes agotados
  (`sillasLibres = 0`). No incluye los que ya salieron.
- **Errores:** 400

```ts
ViajeResumen = { id: string, rutaId: string, origen: string, destino: string,
                 salida: string /* ISO */, llegada: string /* ISO */, duracionMin: number,
                 precio: number, busNumero: string, capacidad: number, sillasLibres: number }
```

### `GET /viajes/disponibilidad?origen=&destino=&desde=YYYY-MM-DD&dias=7`
- **Devuelve 200:** `DisponibilidadDia[]` = `{ fecha: 'YYYY-MM-DD', viajes: number, conSillas: number }[]`
  Alimenta la franja de días y la sugerencia "El jueves 3 hay 4 viajes".

### `GET /viajes/:id`
- **Devuelve 200:** `ViajeResumen`
- **Errores:** 404

### `GET /viajes/:id/sillas`
- **Devuelve 200:** `MapaSillas` = `{ viajeId: string, capacidad: number, ocupadas: number[] }`
  `ocupadas` incluye las sillas vendidas y las que otro usuario tiene reservadas.
  Distribución 2 + 2: las sillas 1 y 2 van a la izquierda del pasillo y la 3 y la 4 a la
  derecha, y así en cada fila.

---

## 3. Compra 🔒

### `POST /reservas`
Aparta las sillas por `VITE_RESERVA_MINUTOS` minutos (10 en producción).
- **Recibe:** `{ viajeId: string, sillas: number[] }`, de 1 a 5 sillas.
- **Devuelve 201:** `Reserva`
- **Errores:** 400 (0 sillas o más de 5), 409 `SILLA_OCUPADA` con `detalles.sillas`

```ts
Reserva = { id: string, viajeId: string, sillas: number[],
            creadaEn: string, expiraEn: string /* ISO */,
            estado: 'activa' | 'pagada' | 'expirada' | 'liberada' }
```

### `PUT /reservas/:id`
Cambia las sillas de una reserva activa. El tiempo que queda **no** se reinicia.
- **Recibe:** `{ sillas: number[] }`
- **Devuelve 200:** `Reserva`
- **Errores:** 400, 409 `SILLA_OCUPADA`, 410 `RESERVA_EXPIRADA`

### `GET /reservas/:id`
- **Devuelve 200:** `Reserva`
- **Errores:** 404, 410 `RESERVA_EXPIRADA`

### `DELETE /reservas/:id`
Libera las sillas cuando el usuario abandona la compra.
- **Devuelve 204**

### `POST /pagos`
Envía el pago a la pasarela externa. En producción los datos de la tarjeta van directo a la
pasarela y aquí solo viaja su token. El mock recibe los datos para poder simular resultados.
- **Recibe:**
  ```ts
  { reservaId: string,
    pasajeros: { silla: number, nombre: string, documento: string }[], // uno por cada silla
    metodo: 'tarjeta' | 'pse',
    tarjeta?: { numero: string, nombre: string, vence: 'MM/AA', cvv: string, cuotas: number },
    pse?: { banco?: string, tipoPersona?: 'natural' | 'juridica' } // opcional: en pasarela externa el banco se elige al redirigir
  }
  ```
- **Devuelve 201:** `Pago` = `{ id: string, estado: 'aprobado' | 'rechazado' | 'pendiente', compraId?: string, mensaje?: string, redirectUrl?: string }`
  - `aprobado`: trae `compraId`. La reserva pasa a `pagada`.
  - `rechazado`: la reserva sigue activa y se puede reintentar mientras quede tiempo.
  - `pendiente` (PSE): si incluye `redirectUrl`, el frontend redirige al banco y al regresar a `/pago/respuesta` consulta `GET /pagos/:id` hasta que el estado cambie; sin `redirectUrl` (pasarela simulada), consulta `GET /pagos/:id` directamente en la pantalla de pago.
- **Errores:** 400, 409 `PAGO_PENDIENTE`, 410 `RESERVA_EXPIRADA`

### `GET /pagos/:id`
- **Devuelve 200:** `Pago` (si continúa `pendiente` y fue iniciado con PSE Checkout Pro, incluye `redirectUrl` con la URL de pasarela persistida).

### `GET /pagos/pendientes` 🔒
Sincroniza rápidamente los cobros `PENDIENTE` del usuario autenticado (sin fallar si hay un error temporal de red) y devuelve únicamente los que continúan vigentes y pendientes.
- **Devuelve 200:** `PagoPendiente[]`
  ```ts
  PagoPendiente = {
    idPago: string,
    codigoCompra: string, // "TR-000123"
    idViaje: string,
    origen: string,
    destino: string,
    fechaSalida: string, // ISO
    sillas: number[],
    total: number,
    metodo: 'PSE' | 'TARJETA',
    estado: 'PENDIENTE',
    urlPasarela: string | null,
    creadoEn: string, // ISO
    expiraEn: string  // ISO
  }
  ```

### `POST /pagos/:idPago/cancelar-pendiente` 🔒
Abandona o cancela de forma segura un intento de pago `PENDIENTE` verificando primero bajo bloqueo pesimista (`FOR UPDATE`) el estado real en Mercado Pago:
- **Si ya fue aprobado en la pasarela (`200 OK`):** NO lo cancela, emite los tiquetes normalmente y responde:
  `{ accion: 'APROBADO', codigoCompra: 'TR-000123', mensaje: '¡Tu pago ya fue aprobado! Tus tiquetes están listos.' }`
- **Si no existe cobro creado en pasarela o fue rechazado/cancelado (`200 OK`):** marca el pago como `RECHAZADO`, libera inmediatamente la reserva (`LIBERADA`) y sus sillas (`LIBRE`), y responde:
  `{ accion: 'CANCELADO', liberado: true, mensaje: 'Intento de pago cancelado. Ya puedes elegir tus sillas nuevamente.' }`
- **Errores:**
  - `403 SIN_PERMISO`: el pago pertenece a otro usuario.
  - `404 NO_ENCONTRADO`: el pago no existe.
  - `409 PAGO_EN_PROCESO_BANCARIO`: existe un cobro activamente `in_process` en el banco y debe verificarse en unos segundos.

### `GET /compras/:id`
- **Devuelve 200:** `Compra`
- **Errores:** 403 (la compra es de otro usuario), 404

```ts
Compra = { id: string /* "TR-000123" */, viaje: ViajeResumen, tiquetes: Tiquete[],
           total: number, metodoPago: 'tarjeta' | 'pse', creadaEn: string,
           estado: 'activa' | 'cancelada', canceladaEn?: string,
           reembolso?: { porcentaje: number, valor: number } }
Tiquete = { id: string, codigo: string /* contenido del QR */, silla: number,
            pasajero: { nombre: string, documento: string } }
```

---

## 4. Mis tiquetes y cancelación 🔒

### `GET /compras?filtro=proximos|pasados|cancelados`
- **Devuelve 200:** `Compra[]` del usuario autenticado.
  - `proximos`: activas que aún no salen, de la más cercana a la más lejana.
  - `pasados`: activas que ya salieron, de la más reciente a la más antigua.
  - `cancelados`: canceladas, de la más reciente a la más antigua.

### `GET /compras/:id/reembolso`
Cotiza el reembolso **antes** de confirmar la cancelación.
- **Devuelve 200:** `CotizacionReembolso`
  ```ts
  { pagado: number, porcentaje: 90 | 50 | 0, valor: number, minutosParaSalida: number }
  ```
  Reglas: más de 24 h → 90 %. Entre 24 h y 2 h → 50 %. Menos de 2 h → 0 %.
- **Errores:** 409 `NO_CANCELABLE`, 409 `REEMBOLSO_NO_DISPONIBLE`

### `POST /compras/:id/cancelar`
- **Devuelve 200:** `Compra` con `estado: 'cancelada'` y `reembolso`. Las sillas quedan libres.
  El porcentaje se calcula otra vez en el servidor en el momento de cancelar.
- **Errores:** 409 `NO_CANCELABLE`, 409 `REEMBOLSO_NO_DISPONIBLE`

---

## 6. Verificación pública de tiquete 🔓

Permite verificar la validez de un tiquete escaneando su código QR. No requiere autenticación.

### `GET /verificar-tiquete`

- **Recibe:** `codigo` (string) — el contenido del código QR del tiquete (ej. `KAMINO|TR-000042|5|7`)
- **Devuelve 200:** `TiqueteVerificacionResponse`
- **Errores:** 404 si el código no corresponde a ningún tiquete

```ts
TiqueteVerificacionResponse = {
  valido: boolean,
  codigoCompra: string,   // "TR-000042"
  viaje: {
    id: string, rutaId: string, origen: string, destino: string,
    salida: string, llegada: string, duracionMin: number,
    precio: number, busNumero: string, capacidad: number, sillasLibres: number
  },
  silla: number,
  pasajero: { nombre: string, documento: string },
  estado: string          // "RESERVADO" | "PAGADO" | "EXPIRADO" | "LIBERADO" | "CANCELADO"
}
```

### `GET /verificar-tiquete/vista`

Vista HTML para verificar un tiquete desde el navegador (ej. al escanear el código QR con un celular).
Devuelve una página legible en lugar de JSON crudo.

- **Recibe:** `codigo` (string) — el contenido del código QR del tiquete
- **Devuelve 200:** página HTML con los datos del tiquete (viaje, silla, pasajero, estado)
- **Errores:** 404 si el código no corresponde a ningún tiquete

---

## 5. Administración 🔒 (solo rol `admin`, si no → 403 `SIN_PERMISO`)

### Rutas
- `GET /admin/rutas` → `Ruta[]`, incluye las inactivas.
- `POST /admin/rutas` recibe `RutaDatos` → 201 `Ruta`
- `PUT /admin/rutas/:id` recibe `RutaDatos` → 200 `Ruta`
- Errores: 400 (el origen es igual al destino, o la duración o el precio no son válidos),
  409 `RUTA_DUPLICADA`

```ts
Ruta = { id: string, origen: string, destino: string, duracionMin: number,
         precio: number, activa: boolean }
RutaDatos = Omit<Ruta, 'id'>
```

### Buses y conductores
- `GET /admin/buses` → `Bus[]`
- `POST /admin/buses` recibe `{ numero: string, placa: string, capacidad: number }` → 201 `Bus`
  (409 `BUS_DUPLICADO`)
- `GET /admin/conductores` → `Conductor[]`
- `POST /admin/conductores` recibe `{ nombres, apellidos, licencia, documento?, telefono? }` → 201 `Conductor`
  (`documento` y `telefono` son opcionales; el backend ya los recibe)

```ts
Bus = { id: string, numero: string, placa: string, capacidad: number,
        distribucion: '2+2', estado: 'disponible' | 'en_viaje' | 'mantenimiento' }
Conductor = { id: string, nombres: string, apellidos: string, licencia: string,
              estado: 'disponible' | 'en_viaje', viajesHoy: number }
```

#### Cambiar el estado de un bus o un conductor
- `PATCH /admin/buses/:id/estado`
  - **Recibe:** `{ estado: 'disponible' | 'mantenimiento' | 'inactivo' }`
  - **Devuelve 200:** `{ id, numero, placa, capacidad, distribucion, estado }`
- `PATCH /admin/conductores/:id/estado`
  - **Recibe:** `{ estado: 'disponible' | 'inactivo' }`
  - **Devuelve 200:** `{ id, nombres, apellidos, licencia, estado, viajesHoy }`
- **Errores** (ambos): 400 `DATOS_INVALIDOS` (estado no válido), 404 `NO_ENCONTRADO` y 409 con
  `mensaje` listo para mostrar:

  | `codigo` | Cuándo |
  |---|---|
  | `BUS_EN_RUTA` | El bus tiene un viaje rodando ahora; no se puede enviar a mantenimiento ni desactivar. |
  | `BUS_CON_VIAJES_PROGRAMADOS` | El bus tiene viajes que aún no salen; no se puede enviar a mantenimiento ni desactivar. |
  | `CONDUCTOR_EN_RUTA` | El conductor tiene un viaje rodando ahora; no se puede desactivar. |
  | `CONDUCTOR_CON_VIAJES_PROGRAMADOS` | El conductor tiene viajes que aún no salen; no se puede desactivar. |

- Volver a `disponible` (reactivar) no tiene restricciones.
- Un bus en `mantenimiento` o `inactivo`, o un conductor `inactivo`, no se puede asignar a un viaje
  (400) ni aparece en `busesLibres` / `conductoresLibres` del 409 de cruce. En "Programar viaje"
  el frontend no los muestra en los selectores ni en el tablero de disponibilidad.

### Viajes (despacho)
- `GET /admin/viajes?fecha=YYYY-MM-DD` → `ViajeAdmin[]`. Alimenta la agenda del día.
  ```ts
  ViajeAdmin = { id: string, rutaId: string, origen: string, destino: string,
                 salida: string, llegada: string, busId: string, busNumero: string,
                 conductorId: string, conductorNombre: string }
  ```
- `POST /admin/viajes`
  - **Recibe:** `{ rutaId: string, fecha: 'YYYY-MM-DD', hora: 'HH:mm', busId: string, conductorId: string }`
  - **Devuelve 201:** `ViajeAdmin`. La llegada se calcula como la salida más la duración de la ruta.
  - **Errores:**
    - 400: la ruta está inactiva, el bus está en mantenimiento o la fecha ya pasó.
    - 409 `CRUCE_BUS` / `CRUCE_CONDUCTOR`:
      ```ts
      detalles: { conflicto: { viajeId, salida, llegada },
                  busesLibres: { id, numero }[], conductoresLibres: { id, nombre }[] }
      ```
      Hay cruce si los intervalos `[salida, llegada)` se solapan para el mismo bus o el mismo conductor.

---

## 6. Propuesta Admin v2 (pendiente backend)

Propuesta del frontend para el rediseño del panel admin. **No cambia nada de lo anterior**: los
campos nuevos son opcionales en las respuestas actuales y los endpoints son nuevos. Ya están
implementados en `src/mocks/` (`VITE_USE_MOCKS=true`). Qué acciones muestra el panel lo decide
`capacidadesAdmin` en `frontend/src/config.ts`: con mocks están todas activas y con el backend
real, apagadas (la interfaz no las muestra ni llama a esos endpoints). Cuando backend implemente
una, se cambia a `true` en ese archivo. El cambio de estado de buses y conductores ya está en el
backend y pasó a la sección 5. Las columnas, filtros y tarjetas cuyo dato no llega en
las respuestas se ocultan.

### Campos nuevos en respuestas existentes (opcionales)

```ts
// GET /admin/viajes?fecha=  →  ViajeAdmin + :
{ estado: 'programado' | 'en_curso' | 'finalizado' | 'cancelado',
  busPlaca: string, capacidad: number, sillasVendidas: number }
// Incluye los viajes cancelados del día. Si `estado` no llega, el frontend lo calcula por la hora.

ProximoViaje = { viajeId: string, salida: string /* ISO */, origen: string, destino: string }

// GET /admin/buses  →  Bus con:
{ estado: 'disponible' | 'con_viaje' | 'en_viaje' | 'mantenimiento' | 'inactivo',
  proximoViaje: ProximoViaje | null }

// GET /admin/conductores  →  Conductor con:
{ estado: 'disponible' | 'con_viaje' | 'en_viaje' | 'inactivo',
  documento: string, telefono: string,   // los mismos que ya recibe el POST
  proximoViaje: ProximoViaje | null }
```

Reglas de estado:
- `en_viaje`: tiene un viaje que está rodando ahora. `con_viaje`: tiene un viaje que sale hoy y
  aún no ha salido. `disponible`: ninguno de los anteriores. Los calcula el sistema.
- `mantenimiento` (solo buses) e `inactivo` los pone el admin (ver "Cambiar el estado de un bus
  o un conductor" en la sección 5).

### Validaciones nuevas al crear
- `POST /admin/buses`: `placa` con formato `ABC-123` (3 letras + 3 números) y `capacidad` de
  1 a 100 sillas. El número interno y la placa siguen siendo únicos (409 `BUS_DUPLICADO`).
- `POST /admin/conductores`: `licencia` es una categoría `C1 | C2 | C3`. El frontend envía la
  cédula en `documento` (solo números, de 6 a 10) y el celular en `telefono` (10 dígitos). Se
  propone que `documento` sea único (409 `CONDUCTOR_DUPLICADO`); hoy solo lo validan los mocks.

### Endpoints nuevos 🔒 (solo rol `admin`)

| Método y ruta | Recibe | Devuelve | Errores |
|---|---|---|---|
| `POST /admin/viajes/:id/cancelar` | — | 200 `ViajeAdmin` con `estado: 'cancelado'` | 404, 409 `VIAJE_NO_CANCELABLE` (ya salió o ya estaba cancelado) |
| `DELETE /admin/buses/:id` | — | 204 | 404, 409 `BUS_CON_VIAJES` |
| `PUT /admin/conductores/:id` | `ConductorDatos` (igual que al crear) | 200 `Conductor` | 400, 404, 409 `CONDUCTOR_DUPLICADO` |
| `DELETE /admin/conductores/:id` | — | 204 | 404, 409 `CONDUCTOR_CON_VIAJES` |

- `BUS_CON_VIAJES` / `CONDUCTOR_CON_VIAJES` (solo al eliminar): tiene viajes programados que
  aún no salen; no se puede eliminar.
- Al cancelar un viaje (propuesta, a confirmar con negocio): sus compras activas quedan
  `cancelada` con reembolso del 100 %, las reservas activas se liberan y el viaje deja de
  aparecer en `GET /viajes`.
- Eliminar puede ser un borrado lógico para conservar el historial de viajes.

### Nuevos códigos de error

| HTTP | `codigo` | Cuándo |
|------|----------|--------|
| 409 | `VIAJE_NO_CANCELABLE` | El viaje ya salió o ya estaba cancelado. |
| 409 | `BUS_CON_VIAJES` | Al eliminar: el bus tiene viajes programados. |
| 409 | `CONDUCTOR_CON_VIAJES` | Al eliminar: el conductor tiene viajes programados. |
| 409 | `CONDUCTOR_DUPLICADO` | Ya existe un conductor con ese documento (cédula). |

### Mapa de sillas con capacidad impar (solo presentación)
Si la capacidad es impar, la silla 1 va sola en la primera fila, a la derecha (junto a la puerta),
y el resto sigue en filas 2 + 2 (2–3 a la izquierda, 4–5 a la derecha…). No cambia la numeración.
