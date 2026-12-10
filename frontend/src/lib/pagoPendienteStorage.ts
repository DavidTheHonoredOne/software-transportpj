import type { DetallePagoPendiente, MetodoPagoPendiente } from '@/types'

export const CLAVE_PAGO_PSE_PENDIENTE = 'kamino.pagoPsePendiente'

export interface ContextoPagoPsePendiente {
  pagoId: string | null
  compraId: string | null
  codigoCompra: string | null
  viajeId: string | null
  redirectUrl: string | null
  usuarioId: string | null
}

function cadenaNoVacia(valor: unknown): string | null {
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor)
  return typeof valor === 'string' && valor.trim().length > 0 ? valor.trim() : null
}

function urlHttpSegura(valor: unknown): string | null {
  const url = cadenaNoVacia(valor)
  if (!url) return null
  return /^https?:\/\//i.test(url) ? url : null
}

export function formatearCodigoCompra(idOCodigo: string | null | undefined): string | null {
  const limpio = cadenaNoVacia(idOCodigo)
  if (!limpio) return null
  if (/^TR-\d+$/i.test(limpio)) return limpio.toUpperCase()
  if (/^\d+$/.test(limpio)) return `TR-${limpio.padStart(6, '0')}`
  return limpio
}

export function urlRetomarPago(codigoCompra?: string | null, pagoId?: string | null): string {
  const codigo = formatearCodigoCompra(codigoCompra)
  const id = cadenaNoVacia(pagoId)
  const params = new URLSearchParams()
  if (codigo) params.set('codigoCompra', codigo)
  if (id) params.set('pagoId', id)
  const qs = params.toString()
  return qs ? `/pago/respuesta?${qs}` : '/pago/respuesta'
}

export function extraerDetallePagoPendiente(origen: unknown): DetallePagoPendiente | null {
  if (typeof origen !== 'object' || origen === null) return null
  const reg = origen as Record<string, unknown>
  const idPago = cadenaNoVacia(reg.idPago)
  if (!idPago) return null
  const codigoRaw = cadenaNoVacia(reg.codigoCompra) ?? cadenaNoVacia(reg.reservaId)
  const codigoCompra = formatearCodigoCompra(codigoRaw) ?? `TR-${idPago.padStart(6, '0')}`
  const metodoRaw = (cadenaNoVacia(reg.metodo) ?? 'PSE').toUpperCase()
  const metodo: MetodoPagoPendiente = metodoRaw === 'TARJETA' ? 'TARJETA' : 'PSE'
  const urlPasarela = urlHttpSegura(reg.urlPasarela)
  const expiraEn = cadenaNoVacia(reg.expiraEn) ?? undefined
  const total = typeof reg.total === 'number' && Number.isFinite(reg.total) ? reg.total : undefined
  const idViaje = cadenaNoVacia(reg.idViaje) ?? undefined
  const reservaId = cadenaNoVacia(reg.reservaId) ?? undefined

  return {
    idPago,
    codigoCompra,
    metodo,
    urlPasarela,
    expiraEn,
    total,
    idViaje,
    reservaId,
  }
}

export function leerContextoPagoPendiente(
  queryPagoId?: string | null,
  queryCodigoCompra?: string | null,
): ContextoPagoPsePendiente {
  let pagoId: string | null = null
  let compraId: string | null = null
  let codigoCompra: string | null = null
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
          codigoCompra =
            formatearCodigoCompra(cadenaNoVacia(reg.codigoCompra)) ?? formatearCodigoCompra(compraId)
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

  const codigoSolicitado = formatearCodigoCompra(queryCodigoCompra)
  const idSolicitado = cadenaNoVacia(queryPagoId)

  // Si en la URL viene un codigoCompra o pagoId de otra compra distinta a la guardada en sessionStorage,
  // no mezclar datos obsoletos de una compra anterior.
  if (codigoSolicitado && codigoCompra && codigoSolicitado !== codigoCompra) {
    return {
      pagoId: idSolicitado,
      compraId: codigoSolicitado,
      codigoCompra: codigoSolicitado,
      viajeId: null,
      redirectUrl: null,
      usuarioId: null,
    }
  }
  if (idSolicitado && pagoId && idSolicitado !== pagoId) {
    return {
      pagoId: idSolicitado,
      compraId: codigoSolicitado,
      codigoCompra: codigoSolicitado,
      viajeId: null,
      redirectUrl: null,
      usuarioId: null,
    }
  }

  if (!pagoId) {
    pagoId = idSolicitado
  }
  if (!codigoCompra) {
    codigoCompra = codigoSolicitado
  }
  if (!compraId && codigoCompra) {
    compraId = codigoCompra
  }

  return { pagoId, compraId, codigoCompra, viajeId, redirectUrl, usuarioId }
}

export function guardarContextoPagoPendiente(contexto: {
  pagoId: string
  compraId: string
  codigoCompra?: string | null
  viajeId?: string | null
  redirectUrl?: string | null
  usuarioId?: string | null
}): void {
  try {
    const codigoCompra =
      formatearCodigoCompra(contexto.codigoCompra) ?? formatearCodigoCompra(contexto.compraId)
    const normalizado = {
      pagoId: contexto.pagoId,
      compraId: contexto.compraId,
      codigoCompra,
      viajeId: cadenaNoVacia(contexto.viajeId),
      redirectUrl: urlHttpSegura(contexto.redirectUrl),
      usuarioId: cadenaNoVacia(contexto.usuarioId),
    }
    sessionStorage.setItem(CLAVE_PAGO_PSE_PENDIENTE, JSON.stringify(normalizado))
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

  if (reservaId && (ctx.compraId || ctx.codigoCompra)) {
    const codigoReserva = formatearCodigoCompra(reservaId)
    return (
      ctx.compraId === reservaId ||
      (codigoReserva !== null && (ctx.compraId === codigoReserva || ctx.codigoCompra === codigoReserva))
    )
  }

  if (!ctx.compraId && viajeId && ctx.viajeId) {
    return ctx.viajeId === viajeId
  }

  return false
}
