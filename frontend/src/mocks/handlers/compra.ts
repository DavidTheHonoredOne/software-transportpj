import dayjs from 'dayjs'
import { http, HttpResponse } from 'msw'
import { config } from '@/config'
import type { CancelarPagoPendienteRespuesta, Pago, PagoPendienteResumen, PagoSolicitud } from '@/types'
import { db, guardar } from '../db'
import type { PagoDb, ReservaDb, ViajeDb } from '../modelo'
import { SILLA_SIEMPRE_OCUPADA } from '../semilla'
import { buscarRuta, compraPublica, crearCompra, reservaPublica, sillasOcupadas, vencerReservas } from '../servicios'
import { API, autenticar, error, latencia, nuevoId } from '../utils'

const MAX_PASAJEROS = 5
/** Segundos que tarda la "pasarela" en confirmar un pago PSE. */
const ESPERA_PSE_S = 4

function validarSillas(sillas: unknown, capacidad: number): string | null {
  if (!Array.isArray(sillas) || sillas.length === 0) return 'Elige al menos una silla.'
  if (sillas.length > MAX_PASAJEROS) return `Máximo ${MAX_PASAJEROS} pasajeros por compra.`
  if (new Set(sillas).size !== sillas.length) return 'Hay sillas repetidas.'
  if (sillas.some((s) => !Number.isInteger(s) || s < 1 || s > capacidad)) return 'Hay sillas que no existen.'
  return null
}

/**
 * Prueba de "silla ocupada": la silla 11 siempre la toma "otra persona" justo antes.
 * Se crea una reserva ajena que vence como cualquier otra, así la prueba se puede repetir.
 */
function simularOtraPersona(viaje: ViajeDb) {
  db.reservas.push({
    id: nuevoId('res'),
    usuarioId: 'u-otra-persona',
    viajeId: viaje.id,
    sillas: [SILLA_SIEMPRE_OCUPADA],
    creadaEn: dayjs().format(),
    expiraEn: dayjs().add(config.reservaMinutos, 'minute').format(),
    estado: 'activa',
  })
}

function conflictos(viaje: ViajeDb, pedidas: number[], nuevas: number[], excluirReservaId?: string) {
  const ocupadas = sillasOcupadas(viaje, excluirReservaId)
  const enConflicto = pedidas.filter((s) => ocupadas.includes(s))
  if (nuevas.includes(SILLA_SIEMPRE_OCUPADA) && !enConflicto.includes(SILLA_SIEMPRE_OCUPADA)) {
    simularOtraPersona(viaje)
    enConflicto.push(SILLA_SIEMPRE_OCUPADA)
  }
  return enConflicto.sort((a, b) => a - b)
}

const sillaOcupada = (sillas: number[]) =>
  error(
    409,
    'SILLA_OCUPADA',
    sillas.length === 1
      ? `La silla ${sillas[0]} ya la tomó otra persona.`
      : `Las sillas ${sillas.join(', ')} ya las tomaron otras personas.`,
    { sillas },
  )

const reservaExpirada = () =>
  error(410, 'RESERVA_EXPIRADA', 'Se acabó el tiempo de la reserva y liberamos tus sillas.')

/** Busca una reserva del usuario; vence las reservas viejas antes. */
function reservaDelUsuario(id: unknown, usuarioId: string): ReservaDb | undefined {
  vencerReservas()
  return db.reservas.find((r) => r.id === id && r.usuarioId === usuarioId)
}

function pagoPublico(p: PagoDb): Pago {
  return { id: p.id, estado: p.estado, compraId: p.compraId, mensaje: p.mensaje }
}

export const compraHandlers = [
  http.post(`${API}/reservas`, async ({ request }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const { viajeId, sillas } = (await request.json()) as { viajeId: string; sillas: number[] }
    const viaje = db.viajes.find((v) => v.id === viajeId)
    if (!viaje) return error(404, 'NO_ENCONTRADO', 'Este viaje no existe.')
    if (viaje.cancelado) return error(400, 'DATOS_INVALIDOS', 'Este viaje fue cancelado por la empresa.')
    if (dayjs(viaje.salida).isBefore(dayjs())) return error(400, 'DATOS_INVALIDOS', 'Este viaje ya salió.')
    const bus = db.buses.find((b) => b.id === viaje.busId)!
    const invalido = validarSillas(sillas, bus.capacidad)
    if (invalido) return error(400, 'DATOS_INVALIDOS', invalido)

    // Una sola compra en curso por usuario: se liberan sus reservas activas anteriores.
    for (const r of db.reservas) {
      if (r.usuarioId === usuario.id && r.estado === 'activa') r.estado = 'liberada'
    }
    const enConflicto = conflictos(viaje, sillas, sillas)
    if (enConflicto.length) {
      guardar()
      return sillaOcupada(enConflicto)
    }
    const ahora = dayjs()
    const reserva: ReservaDb = {
      id: nuevoId('res'),
      usuarioId: usuario.id,
      viajeId,
      sillas: [...sillas].sort((a, b) => a - b),
      creadaEn: ahora.format(),
      expiraEn: ahora.add(config.reservaMinutos, 'minute').format(),
      estado: 'activa',
    }
    db.reservas.push(reserva)
    guardar()
    return HttpResponse.json(reservaPublica(reserva), { status: 201 })
  }),

  http.put(`${API}/reservas/:id`, async ({ request, params }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const reserva = reservaDelUsuario(params.id, usuario.id)
    if (!reserva) return error(404, 'NO_ENCONTRADO', 'La reserva no existe.')
    if (reserva.estado === 'expirada') return reservaExpirada()
    if (reserva.estado !== 'activa') return error(409, 'RESERVA_NO_ACTIVA', 'La reserva ya no está activa.')
    const { sillas } = (await request.json()) as { sillas: number[] }
    const viaje = db.viajes.find((v) => v.id === reserva.viajeId)!
    const bus = db.buses.find((b) => b.id === viaje.busId)!
    const invalido = validarSillas(sillas, bus.capacidad)
    if (invalido) return error(400, 'DATOS_INVALIDOS', invalido)
    const nuevas = sillas.filter((s) => !reserva.sillas.includes(s))
    const enConflicto = conflictos(viaje, sillas, nuevas, reserva.id)
    if (enConflicto.length) {
      guardar()
      return sillaOcupada(enConflicto)
    }
    reserva.sillas = [...sillas].sort((a, b) => a - b)
    guardar()
    return HttpResponse.json(reservaPublica(reserva))
  }),

  http.get(`${API}/reservas/:id`, async ({ request, params }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const reserva = reservaDelUsuario(params.id, usuario.id)
    if (!reserva) return error(404, 'NO_ENCONTRADO', 'La reserva no existe.')
    if (reserva.estado === 'expirada') return reservaExpirada()
    return HttpResponse.json(reservaPublica(reserva))
  }),

  http.delete(`${API}/reservas/:id`, async ({ request, params }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const reserva = reservaDelUsuario(params.id, usuario.id)
    if (reserva?.estado === 'activa') {
      reserva.estado = 'liberada'
      guardar()
    }
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/pagos`, async ({ request }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const solicitud = (await request.json()) as PagoSolicitud
    const reserva = reservaDelUsuario(solicitud.reservaId, usuario.id)
    if (!reserva) return error(404, 'NO_ENCONTRADO', 'La reserva no existe.')
    if (reserva.estado === 'expirada') return reservaExpirada()
    if (reserva.estado !== 'activa') return error(409, 'RESERVA_NO_ACTIVA', 'La reserva ya no está activa.')

    const pasajeros = solicitud.pasajeros ?? []
    const mismasSillas =
      pasajeros.length === reserva.sillas.length && pasajeros.every((p) => reserva.sillas.includes(p.silla))
    if (!mismasSillas) return error(400, 'DATOS_INVALIDOS', 'Debe haber un pasajero por cada silla reservada.')
    if (pasajeros.some((p) => p.nombre?.trim().length < 3 || p.documento?.trim().length < 5)) {
      return error(400, 'DATOS_INVALIDOS', 'Cada pasajero necesita nombre completo y documento.')
    }

    const pago: PagoDb = {
      id: nuevoId('pago'),
      reservaId: reserva.id,
      usuarioId: usuario.id,
      estado: 'pendiente',
      metodo: solicitud.metodo,
      pasajeros,
      pse: solicitud.pse,
    }
    db.pagos.push(pago)

    if (solicitud.metodo === 'tarjeta') {
      const numero = solicitud.tarjeta?.numero.replace(/\D/g, '') ?? ''
      if (numero.length < 13) return error(400, 'DATOS_INVALIDOS', 'El número de la tarjeta no es válido.')
      if (numero.endsWith('0000')) {
        pago.estado = 'rechazado'
        pago.mensaje = 'Puede ser saldo insuficiente o datos incorrectos.'
        guardar()
      } else {
        crearCompra(reserva, pago)
      }
    } else {
      if (!solicitud.pse?.banco) return error(400, 'DATOS_INVALIDOS', 'Elige tu banco.')
      pago.resuelveEn = dayjs().add(ESPERA_PSE_S, 'second').format()
      guardar()
    }
    return HttpResponse.json(pagoPublico(pago), { status: 201 })
  }),

  http.get(`${API}/pagos/pendientes`, async ({ request }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    vencerReservas()

    const resultado: PagoPendienteResumen[] = []
    for (const pago of db.pagos) {
      if (pago.usuarioId !== usuario.id || pago.estado !== 'pendiente') continue
      const reserva = db.reservas.find((r) => r.id === pago.reservaId)
      if (!reserva || reserva.estado !== 'activa') continue
      const viaje = db.viajes.find((v) => v.id === reserva.viajeId)
      const ruta = viaje ? buscarRuta(viaje.rutaId) : undefined
      if (!viaje || !ruta) continue
      resultado.push({
        idPago: pago.id,
        codigoCompra: pago.compraId ?? reserva.id.toUpperCase(),
        idViaje: viaje.id,
        origen: ruta.origen,
        destino: ruta.destino,
        fechaSalida: viaje.salida,
        sillas: reserva.sillas,
        total: ruta.precio * reserva.sillas.length,
        metodo: pago.metodo === 'pse' ? 'PSE' : 'TARJETA',
        estado: 'PENDIENTE',
        urlPasarela: null,
        creadoEn: reserva.creadaEn,
        expiraEn: reserva.expiraEn,
      })
    }
    return HttpResponse.json(resultado)
  }),

  http.post(`${API}/pagos/:idPago/cancelar-pendiente`, async ({ request, params }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const pago = db.pagos.find((p) => p.id === params.idPago)
    if (!pago) return error(404, 'NO_ENCONTRADO', 'El pago no existe.')
    if (pago.usuarioId !== usuario.id) return error(403, 'SIN_PERMISO', 'Este pago pertenece a otra cuenta.')

    const reserva = reservaDelUsuario(pago.reservaId, usuario.id)
    if (pago.estado === 'aprobado' && pago.compraId) {
      const resp: CancelarPagoPendienteRespuesta = {
        accion: 'APROBADO',
        codigoCompra: pago.compraId,
        mensaje: '¡Tu pago ya fue aprobado! Tus tiquetes están listos.',
      }
      return HttpResponse.json(resp)
    }

    if (pago.estado === 'pendiente' && pago.resuelveEn && !dayjs().isBefore(pago.resuelveEn) && reserva?.estado === 'activa' && !/rechaza/i.test(pago.pse?.banco ?? '')) {
      const compra = crearCompra(reserva, pago)
      const resp: CancelarPagoPendienteRespuesta = {
        accion: 'APROBADO',
        codigoCompra: compra.id,
        mensaje: '¡Tu pago ya fue aprobado! Tus tiquetes están listos.',
      }
      return HttpResponse.json(resp)
    }

    pago.estado = 'rechazado'
    pago.mensaje = 'Intento de pago cancelado por el usuario.'
    if (reserva?.estado === 'activa') {
      reserva.estado = 'liberada'
    }
    guardar()
    const resp: CancelarPagoPendienteRespuesta = {
      accion: 'CANCELADO',
      liberado: true,
      mensaje: 'Intento de pago cancelado. Ya puedes elegir tus sillas nuevamente.',
    }
    return HttpResponse.json(resp)
  }),

  http.get(`${API}/pagos/:id`, async ({ request, params }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const pago = db.pagos.find((p) => p.id === params.id && p.usuarioId === usuario.id)
    if (!pago) return error(404, 'NO_ENCONTRADO', 'El pago no existe.')

    // La "pasarela" responde a los pocos segundos.
    if (pago.estado === 'pendiente' && pago.resuelveEn && !dayjs().isBefore(pago.resuelveEn)) {
      const reserva = reservaDelUsuario(pago.reservaId, usuario.id)!
      if (reserva.estado !== 'activa') {
        pago.estado = 'rechazado'
        pago.mensaje = 'El banco no confirmó el pago antes de que venciera la reserva.'
        guardar()
      } else if (/rechaza/i.test(pago.pse?.banco ?? '')) {
        pago.estado = 'rechazado'
        pago.mensaje = 'Tu banco rechazó el débito.'
        guardar()
      } else {
        crearCompra(reserva, pago)
      }
    }
    return HttpResponse.json(pagoPublico(pago))
  }),

  http.get(`${API}/compras/:id`, async ({ request, params }) => {
    await latencia()
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    const compra = db.compras.find((c) => c.id === params.id)
    if (!compra) return error(404, 'NO_ENCONTRADO', 'La compra no existe.')
    if (compra.usuarioId !== usuario.id) return error(403, 'SIN_PERMISO', 'Esta compra es de otra cuenta.')
    return HttpResponse.json(compraPublica(compra))
  }),
]
