# Backend

Carpeta del equipo de backend. Todavía está vacía.

**Qué hay que hacer:** implementar [`../docs/api.md`](../docs/api.md).

- Servidor en **http://localhost:8000**
- Todas las rutas bajo **`/api`** (ej. `POST http://localhost:8000/api/auth/login`)
- JSON en camelCase, errores con el formato `{ codigo, mensaje, detalles }` del contrato
- Autenticación con `Authorization: Bearer <token>`

El frontend ya consume ese contrato. Para probar juntos, en `frontend/.env` poner
`VITE_USE_MOCKS=false` (ver el README de la raíz, sección "Conectar el backend real").
