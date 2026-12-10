import dayjs from 'dayjs'
import type { Compra, Reserva, ViajeResumen } from '@/types'
import { db, guardar } from './db'
import type { CompraDb, PagoDb, ReservaDb, ViajeDb } from './modelo'

/** Marca como expiradas las reservas activas que ya vencieron (libera sus sillas). */
export function vencerReservas() {
  const ahora = dayjs()
  let cambio = false
  for (const r of db.reservas) {
    if (r.estado === 'activa' && dayjs(r.expiraEn).isBefore(ahora)) {
      r.estado = 'expirada'
      cambio = true
    }
  }
  if (cambio) guardar()
}

/** Sillas vendidas + reservadas por reservas activas (opcionalmente sin contar una reserva). */
export function sillasOcupadas(viaje: ViajeDb, excluirReservaId?: string): number[] {
  vencerReservas()
  const reservadas = db.reservas
    .filter((r) => r.viajeId === viaje.id && r.estado === 'activa' && r.id !== excluirReservaId)
    .flatMap((r) => r.sillas)
  return [...new Set([...viaje.vendidas, ...reservadas])].sort((a, b) => a - b)
}

export const buscarRuta = (id: string) => db.rutas.find((r) => r.id === id)

export function resumenViaje(viaje: ViajeDb): ViajeResumen {
  const ruta = buscarRuta(viaje.rutaId)!
  const bus = db.buses.find((b) => b.id === viaje.busId)!
  return {
    id: viaje.id,
    rutaId: ruta.id,
    origen: ruta.origen,
    destino: ruta.destino,
    salida: viaje.salida,
    llegada: dayjs(viaje.salida).add(ruta.duracionMin, 'minute').format(),
    duracionMin: ruta.duracionMin,
    precio: ruta.precio,
    busNumero: bus.numero,
    capacidad: bus.capacidad,
    sillasLibres: bus.capacidad - sillasOcupadas(viaje).length,
  }
}

const normalizar = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

export const mismaCiudad = (a: string, b: string) => normalizar(a) === normalizar(b)

/** Viajes de una ruta activa en un día, que aún no han salido. */
export function viajesDelDia(origen: string, destino: string, fecha: string): ViajeDb[] {
  const ahora = dayjs()
  const rutasIds = db.rutas
    .filter((r) => r.activa && mismaCiudad(r.origen, origen) && mismaCiudad(r.destino, destino))
    .map((r) => r.id)
  return db.viajes
    .filter(
      (v) =>
        rutasIds.includes(v.rutaId) &&
        !v.cancelado &&
        dayjs(v.salida).format('YYYY-MM-DD') === fecha &&
        dayjs(v.salida).isAfter(ahora),
    )
    .sort((a, b) => a.salida.localeCompare(b.salida))
}

/** Reserva tal como la expone la API (sin el usuario). */
export function reservaPublica(r: ReservaDb): Reserva {
  return { id: r.id, viajeId: r.viajeId, sillas: r.sillas, creadaEn: r.creadaEn, expiraEn: r.expiraEn, estado: r.estado }
}

export function compraPublica(c: CompraDb): Compra {
  const viaje = db.viajes.find((v) => v.id === c.viajeId)!
  return {
    id: c.id,
    viaje: resumenViaje(viaje),
    tiquetes: c.pasajeros.map((p) => ({
      id: `${c.id}-${p.silla}`,
      codigo: `KAMINO|${c.id}|${viaje.id}|${p.silla}`,
      silla: p.silla,
      pasajero: { nombre: p.nombre, documento: p.documento },
    })),
    total: c.total,
    metodoPago: c.metodoPago,
    creadaEn: c.creadaEn,
    estado: c.estado,
    canceladaEn: c.canceladaEn,
    reembolso: c.reembolso,
  }
}

/** Convierte una reserva pagada en compra: las sillas pasan a vendidas. */
export function crearCompra(reserva: ReservaDb, pago: PagoDb): CompraDb {
  const viaje = db.viajes.find((v) => v.id === reserva.viajeId)!
  const ruta = buscarRuta(viaje.rutaId)!
  db.consecutivoCompra += 1
  const compra: CompraDb = {
    id: `TR-${String(db.consecutivoCompra).padStart(6, '0')}`,
    usuarioId: reserva.usuarioId,
    viajeId: viaje.id,
    pasajeros: [...pago.pasajeros].sort((a, b) => a.silla - b.silla),
    total: ruta.precio * reserva.sillas.length,
    metodoPago: pago.metodo,
    creadaEn: dayjs().format(),
    estado: 'activa',
  }
  viaje.vendidas = [...new Set([...viaje.vendidas, ...reserva.sillas])]
  reserva.estado = 'pagada'
  pago.estado = 'aprobado'
  pago.compraId = compra.id
  db.compras.push(compra)
  guardar()
  return compra
}
