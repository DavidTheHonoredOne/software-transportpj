import type { RequestHandler } from 'msw'
import { authHandlers } from './auth'
import { viajesHandlers } from './viajes'
import { compraHandlers } from './compra'
import { tiquetesHandlers } from './tiquetes'
import { adminHandlers } from './admin'

/** Cada módulo agrega aquí sus handlers (auth, viajes, compra, tiquetes, admin). */
export const handlers: RequestHandler[] = [
  ...authHandlers,
  ...viajesHandlers,
  ...compraHandlers,
  ...tiquetesHandlers,
  ...adminHandlers,
]
