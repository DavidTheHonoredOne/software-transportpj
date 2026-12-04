import dayjs from 'dayjs'
import { http, HttpResponse } from 'msw'
import { porcentajeReembolso } from '@/lib/reembolso'
import type { CotizacionReembolso, FiltroCompras } from '@/types'
import { db, guardar } from '../db'
import type { CompraDb, UsuarioDb } from '../modelo'
import { compraPublica } from '../servicios'
import { API, autenticar, error, latencia } from '../utils'

const FILTROS: FiltroCompras[] = ['proximos', 'pasados', 'cancelados']

const salidaDe = (c: CompraDb) => db.viajes.find((v) => v.id === c.viajeId)!.salida

/** Busca una compra del usuario o devuelve la respuesta de error correspondiente. */
function compraDelUsuario(id: unknown, usuario: UsuarioDb): CompraDb | Response {
  const compra = db.compras.find((c) => c.id === id)
  if (!compra) return error(404, 'NO_ENCONTRADO', 'La compra no existe.')
  if (compra.usuarioId !== usuario.id) return error(403, 'SIN_PERMISO', 'Esta compra es de otra cuenta.')
  return compra
}

/** Cotiza el reembolso con la regla 4 del negocio, o 409 si ya no se puede cancelar. */
function cotizar(compra: CompraDb): CotizacionReembolso | Response {
  if (compra.estado === 'cancelada') return error(409, 'NO_CANCELABLE', 'Esta compra ya estaba cancelada.')
  const minutosParaSalida = dayjs(salidaDe(compra)).diff(dayjs(), 'minute')
  if (minutosParaSalida <= 0) return error(409, 'NO_CANCELABLE', 'El bus ya salió; esta compra no se puede cancelar.')
  const porcentaje = porcentajeReembolso(minutosParaSalida)
  return {
    pagado: compra.total,
    porcentaje,
    valor: Math.round((compra.total * porcentaje) / 100),
    minutosParaSalida,
  }
}

export const tiquetesHandlers = [
  http.get(`${API}/compras`, async ({ request }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const filtro = new URL(request.url).searchParams.get('filtro') as FiltroCompras | null
    if (!filtro || !FILTROS.includes(filtro)) {
      return error(400, 'DATOS_INVALIDOS', 'Filtro no válido.', { filtro: 'Usa proximos, pasados o cancelados.' })
    }

    const ahora = dayjs()
    const propias = db.compras.filter((c) => c.usuarioId === usuario.id)
    let lista: CompraDb[]
    if (filtro === 'cancelados') {
      lista = propias
        .filter((c) => c.estado === 'cancelada')
        .sort((a, b) => (b.canceladaEn ?? '').localeCompare(a.canceladaEn ?? ''))
    } else {
      const activas = propias.filter((c) => c.estado === 'activa')
      lista =
        filtro === 'proximos'
          ? activas.filter((c) => dayjs(salidaDe(c)).isAfter(ahora)).sort((a, b) => salidaDe(a).localeCompare(salidaDe(b)))
          : activas.filter((c) => !dayjs(salidaDe(c)).isAfter(ahora)).sort((a, b) => salidaDe(b).localeCompare(salidaDe(a)))
    }
    return HttpResponse.json(lista.map(compraPublica))
  }),

  http.get(`${API}/compras/:id/reembolso`, async ({ request, params }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const compra = compraDelUsuario(params.id, usuario)
    if (compra instanceof Response) return compra
    const cotizacion = cotizar(compra)
    return cotizacion instanceof Response ? cotizacion : HttpResponse.json(cotizacion)
  }),

  http.post(`${API}/compras/:id/cancelar`, async ({ request, params }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const compra = compraDelUsuario(params.id, usuario)
    if (compra instanceof Response) return compra
    // El porcentaje se vuelve a calcular en el momento de cancelar (contrato).
    const cotizacion = cotizar(compra)
    if (cotizacion instanceof Response) return cotizacion

    compra.estado = 'cancelada'
    compra.canceladaEn = dayjs().format()
    compra.reembolso = { porcentaje: cotizacion.porcentaje, valor: cotizacion.valor }
    const viaje = db.viajes.find((v) => v.id === compra.viajeId)!
    const sillas = compra.pasajeros.map((p) => p.silla)
    viaje.vendidas = viaje.vendidas.filter((s) => !sillas.includes(s))
    guardar()
    return HttpResponse.json(compraPublica(compra))
  }),
]
