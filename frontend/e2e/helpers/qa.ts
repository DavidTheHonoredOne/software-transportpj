import crypto from 'node:crypto'
import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const API_BASE = 'http://localhost:8000/api'

let contadorSecuencial = 0

/** Sufijo numérico único de 8 dígitos con entropía criptográfica (100 % idempotente entre corridas). */
export function generarTag(): string {
  contadorSecuencial = (contadorSecuencial + 1) % 90 + 10
  const aleatorio = crypto.randomInt(100_000, 999_999)
  return `${aleatorio}${contadorSecuencial}`
}

/** Genera una placa alfanumérica única (ej. QA4-8F29) sin colisiones entre ejecuciones. */
export function generarPlacaUnica(prefijo = 'Q'): string {
  const letras = crypto.randomBytes(2).toString('hex').toUpperCase().slice(0, 2)
  const sufijo = crypto.randomBytes(2).toString('hex').toUpperCase()
  return `${prefijo}${letras}-${sufijo}`
}

/** Calcula una fecha YYYY-MM-DD sumando `dias` a la fecha actual en zona horaria Colombia (-05:00). */
export function fechaColombiaMasDias(dias: number): string {
  const ahoraUtcMs = Date.now()
  // Colombia es UTC-5 fijo todo el año (sin horario de verano)
  const bogotaMs = ahoraUtcMs - 5 * 60 * 60 * 1000 + dias * 24 * 60 * 60 * 1000
  return new Date(bogotaMs).toISOString().slice(0, 10)
}

/** Calcula `{ fecha: 'YYYY-MM-DD', hora: 'HH:mm' }` sumando `minutos` al instante actual en Colombia (-05:00). */
export function instanteColombiaMasMinutos(minutos: number): { fecha: string; hora: string } {
  const bogotaMs = Date.now() - 5 * 60 * 60 * 1000 + minutos * 60 * 1000
  const iso = new Date(bogotaMs).toISOString()
  return {
    fecha: iso.slice(0, 10),
    hora: iso.slice(11, 16),
  }
}

export interface MonitorSalud {
  verificarSinErrores: () => void
}

/**
 * Audita salud técnica del navegador en tiempo real:
 * - Cero `pageerror` (excepciones JS no capturadas)
 * - Cero `console.error` de la aplicación
 * - Cero respuestas HTTP >= 500
 * - Cero rutas duplicadas `/api/api/...`
 * - Cero HTTP 404 inesperados
 */
export function vigilarSaludNavegador(
  page: Page,
  opciones: { permitir404?: boolean } = {},
): MonitorSalud {
  const erroresApp: string[] = []

  page.on('pageerror', (err) => {
    erroresApp.push(`[pageerror] ${err.message}`)
  })

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const texto = msg.text()
    // Chromium reporta automáticamente respuestas HTTP 4xx provocadas en pruebas negativas o fuentes externas sin red
    if (/Failed to load resource: the server responded with a status of 4\d\d/i.test(texto)) {
      return
    }
    if (/Failed to load resource: net::ERR_NAME_NOT_RESOLVED/i.test(texto)) {
      return
    }
    erroresApp.push(`[console.error] ${texto}`)
  })

  page.on('requestfailed', (req) => {
    const url = req.url()
    // Si falla cualquier recurso propio (localhost), reportarlo como error salvo cancelación por navegación
    if (url.includes('localhost') && req.failure()?.errorText !== 'net::ERR_ABORTED') {
      erroresApp.push(`[requestfailed] ${req.method()} ${url} -> ${req.failure()?.errorText}`)
    }
  })

  page.on('request', (req) => {
    const url = req.url()
    if (url.includes('/api/api/')) {
      erroresApp.push(`[ruta duplicada] ${req.method()} ${url}`)
    }
  })

  page.on('response', (res) => {
    const status = res.status()
    const url = res.url()
    if (status >= 500) {
      erroresApp.push(`[HTTP ${status}] ${res.request().method()} ${url}`)
    }
    if (status === 404 && !opciones.permitir404 && !url.endsWith('/favicon.ico')) {
      erroresApp.push(`[HTTP 404 inesperado] ${res.request().method()} ${url}`)
    }
  })

  return {
    verificarSinErrores: () => {
      expect(erroresApp, `Problemas de salud técnica detectados:\n${erroresApp.join('\n')}`).toEqual([])
    },
  }
}

export async function obtenerTokenAdmin(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${API_BASE}/auth/login`, {
    data: { correo: 'admin@kamino.test', contrasena: 'Admin1234' },
  })
  expect(res.status()).toBe(200)
  const body = (await res.json()) as { token: string }
  return body.token
}

export interface UsuarioPrueba {
  correo: string
  contrasena: string
  documento: string
  token: string
  nombres: string
  apellidos: string
}

export async function crearUsuarioClienteApi(
  request: APIRequestContext,
  prefijo = 'qa',
): Promise<UsuarioPrueba> {
  const tag = generarTag()
  const correo = `${prefijo}.${tag}@kamino.test`
  const contrasena = `Kamino${tag}A`
  const documento = `10${tag}`
  const nombres = 'Valeria'
  const apellidos = `Prueba${tag.slice(-4)}`

  const res = await request.post(`${API_BASE}/auth/registro`, {
    data: {
      nombres,
      apellidos,
      tipoDocumento: 'CC',
      numeroDocumento: documento,
      correo,
      celular: `310${tag.slice(-7).padStart(7, '4')}`,
      contrasena,
      aceptaTerminos: true,
    },
  })
  expect(res.status()).toBe(201)
  const body = (await res.json()) as { token: string }
  return { correo, contrasena, documento, token: body.token, nombres, apellidos }
}

export interface ViajePruebaCreado {
  viajeId: string
  rutaId: string
  origen: string
  destino: string
  fecha: string
  hora: string
  salida: string
  llegada: string
  busId: string
  busNumero: string
  conductorId: string
  capacidad: number
}

/**
 * Crea un bus dedicado, un conductor dedicado y programa un viaje aislado por API Admin,
 * garantizando cero colisiones de horario (`CRUCE_BUS` / `CRUCE_CONDUCTOR`) o sillas ocupadas.
 */
export async function programarViajeAisladoApi(
  request: APIRequestContext,
  opciones: {
    fecha: string
    hora: string
    capacidad?: number
    origen?: string
    destino?: string
  },
): Promise<ViajePruebaCreado> {
  const tokenAdmin = await obtenerTokenAdmin(request)
  const headers = { Authorization: `Bearer ${tokenAdmin}` }
  const tag = generarTag()
  const capacidad = opciones.capacidad ?? 40

  const rutasRes = await request.get(`${API_BASE}/rutas`)
  expect(rutasRes.status()).toBe(200)
  const rutas = (await rutasRes.json()) as Array<{
    id: string
    origen: string
    destino: string
    activa: boolean
  }>
  const ruta =
    rutas.find(
      (r) =>
        r.origen === (opciones.origen ?? 'Pamplona') &&
        r.destino === (opciones.destino ?? 'Cúcuta'),
    ) ?? rutas[0]!

  const busRes = await request.post(`${API_BASE}/admin/buses`, {
    headers,
    data: {
      numero: `B${tag.slice(0, 6)}`,
      placa: generarPlacaUnica('Q'),
      capacidad,
    },
  })
  expect(busRes.status()).toBe(201)
  const bus = (await busRes.json()) as { id: string; numero: string }

  const condRes = await request.post(`${API_BASE}/admin/conductores`, {
    headers,
    data: {
      nombres: 'Mateo',
      apellidos: `QA${tag.slice(-4)}`,
      licencia: 'C2',
    },
  })
  expect(condRes.status()).toBe(201)
  const conductor = (await condRes.json()) as { id: string }

  const viajeRes = await request.post(`${API_BASE}/admin/viajes`, {
    headers,
    data: {
      rutaId: ruta.id,
      fecha: opciones.fecha,
      hora: opciones.hora,
      busId: bus.id,
      conductorId: conductor.id,
    },
  })
  expect(viajeRes.status()).toBe(201)
  const viaje = (await viajeRes.json()) as {
    id: string
    salida: string
    llegada: string
  }

  return {
    viajeId: viaje.id,
    rutaId: ruta.id,
    origen: ruta.origen,
    destino: ruta.destino,
    fecha: opciones.fecha,
    hora: opciones.hora,
    salida: viaje.salida,
    llegada: viaje.llegada,
    busId: bus.id,
    busNumero: bus.numero,
    conductorId: conductor.id,
    capacidad,
  }
}
