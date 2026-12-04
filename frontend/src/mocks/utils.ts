import { delay, HttpResponse } from 'msw'
import type { ErrorApi } from '@/types'
import { db } from './db'
import type { UsuarioDb } from './modelo'

export const API = '*/api'

/** Latencia simulada para que se vean los estados de carga. */
export const latencia = () => delay(350)

export function error(estado: number, codigo: string, mensaje: string, detalles?: Record<string, unknown>) {
  return HttpResponse.json<ErrorApi>({ codigo, mensaje, ...(detalles ? { detalles } : {}) }, { status: estado })
}

export const crearToken = (usuarioId: string) => `mock-token.${usuarioId}`

/** Devuelve el usuario del token o una respuesta 401. */
export function autenticar(request: Request): UsuarioDb | Response {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  const usuario = token?.startsWith('mock-token.')
    ? db.usuarios.find((u) => u.id === token.slice('mock-token.'.length))
    : undefined
  return usuario ?? error(401, 'NO_AUTENTICADO', 'Tu sesión venció. Ingresa de nuevo.')
}

/** Devuelve el usuario admin o una respuesta 401/403. */
export function autenticarAdmin(request: Request): UsuarioDb | Response {
  const usuario = autenticar(request)
  if (usuario instanceof Response) return usuario
  if (usuario.rol !== 'admin') {
    return error(403, 'SIN_PERMISO', 'Tu cuenta no tiene permiso para administrar rutas y despachos.')
  }
  return usuario
}

/** Usuario sin la contraseña, como lo expone la API. */
export function usuarioPublico(u: UsuarioDb) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { contrasena, ...resto } = u
  return resto
}

export const nuevoId = (prefijo: string) => `${prefijo}-${crypto.randomUUID().slice(0, 8)}`
