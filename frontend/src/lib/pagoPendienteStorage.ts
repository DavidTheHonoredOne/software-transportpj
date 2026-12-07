export const CLAVE_PAGO_PSE_PENDIENTE = 'kamino.pagoPsePendiente'

export interface ContextoPagoPsePendiente {
  pagoId: string | null
  compraId: string | null
  viajeId: string | null
  redirectUrl: string | null
  usuarioId: string | null
}

function cadenaNoVacia(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim().length > 0 ? valor.trim() : null
}

function urlHttpSegura(valor: unknown): string | null {
  const url = cadenaNoVacia(valor)
  if (!url) return null
  return /^https?:\/\//i.test(url) ? url : null
}

export function leerContextoPagoPendiente(queryPagoId?: string | null): ContextoPagoPsePendiente {
  let pagoId: string | null = null
  let compraId: string | null = null
  let viajeId: string | null = null
  let redirectUrl: string | null = null
  let usuarioId: string | null = null

  try {
    const guardado = sessionStorage.getItem(CLAVE_PAGO_PSE_PENDIENTE)
    if (guardado) {
      try {
        const parsed: unknown = JSON.parse(guardado)
        if (typeof parsed === 'object' && parsed !== null) {
          const reg = parsed as Record<string, unknown>
          pagoId = cadenaNoVacia(reg.pagoId)
          compraId = cadenaNoVacia(reg.compraId)
          viajeId = cadenaNoVacia(reg.viajeId)
          redirectUrl = urlHttpSegura(reg.redirectUrl)
          usuarioId = cadenaNoVacia(reg.usuarioId)
        } else {
          pagoId = cadenaNoVacia(parsed)
        }
      } catch {
        pagoId = cadenaNoVacia(guardado)
      }
    }
  } catch {
    // sessionStorage puede no estar disponible en entornos restringidos
  }

  if (!pagoId) {
    pagoId = cadenaNoVacia(queryPagoId)
  }

  return { pagoId, compraId, viajeId, redirectUrl, usuarioId }
}

export function guardarContextoPagoPendiente(contexto: {
  pagoId: string
  compraId: string
  viajeId: string
  redirectUrl: string
  usuarioId?: string | null
}): void {
  try {
    sessionStorage.setItem(CLAVE_PAGO_PSE_PENDIENTE, JSON.stringify(contexto))
  } catch {
    // Ignorar errores de cuota o acceso restringido
  }
}

export function limpiarContextoPagoPendiente(): void {
  try {
    sessionStorage.removeItem(CLAVE_PAGO_PSE_PENDIENTE)
  } catch {
    // Ignorar errores de acceso restringido
  }
}

/**
 * Determina si el pago pendiente en `sessionStorage` corresponde a la compra/viaje activo actual
 * y no pertenece a otra cuenta o a otro viaje distinto.
 */
export function tienePagoPendienteParaReserva(
  reservaId: string | null | undefined,
  viajeId: string | null | undefined,
  usuarioActualId?: string | null,
): boolean {
  const ctx = leerContextoPagoPendiente()
  if (!ctx.pagoId) return false

  // Si el contexto está ligado a un usuario, exigir que coincida con la sesión activa actual.
  if (ctx.usuarioId && (!usuarioActualId || ctx.usuarioId !== usuarioActualId)) {
    return false
  }

  // Si ambos tienen viajeId y no coinciden, el pago pendiente corresponde a otro viaje.
  if (viajeId && ctx.viajeId && ctx.viajeId !== viajeId) {
    return false
  }

  if (reservaId && ctx.compraId) {
    return ctx.compraId === reservaId
  }

  if (!ctx.compraId && viajeId && ctx.viajeId) {
    return ctx.viajeId === viajeId
  }

  return false
}
