import dayjs from 'dayjs'
import { http, HttpResponse } from 'msw'
import type { DisponibilidadDia, MapaSillas } from '@/types'
import { db } from '../db'
import { resumenViaje, sillasOcupadas, viajesDelDia } from '../servicios'
import { API, error, latencia } from '../utils'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

export const viajesHandlers = [
  http.get(`${API}/ciudades`, async () => {
    await latencia()
    const ciudades = new Set(db.rutas.filter((r) => r.activa).flatMap((r) => [r.origen, r.destino]))
    return HttpResponse.json([...ciudades].sort((a, b) => a.localeCompare(b, 'es')))
  }),

  http.get(`${API}/rutas`, async () => {
    await latencia()
    return HttpResponse.json(db.rutas.filter((r) => r.activa))
  }),

  http.get(`${API}/viajes`, async ({ request }) => {
    await latencia()
    const url = new URL(request.url)
    const origen = url.searchParams.get('origen') ?? ''
    const destino = url.searchParams.get('destino') ?? ''
    const fecha = url.searchParams.get('fecha') ?? ''
    if (!origen || !destino || !FECHA.test(fecha)) {
      return error(400, 'DATOS_INVALIDOS', 'Indica origen, destino y fecha (YYYY-MM-DD).')
    }
    return HttpResponse.json(viajesDelDia(origen, destino, fecha).map(resumenViaje))
  }),

  // Debe ir antes de /viajes/:id para que "disponibilidad" no se tome como id.
  http.get(`${API}/viajes/disponibilidad`, async ({ request }) => {
    await latencia()
    const url = new URL(request.url)
    const origen = url.searchParams.get('origen') ?? ''
    const destino = url.searchParams.get('destino') ?? ''
    const desde = url.searchParams.get('desde') ?? ''
    const dias = Math.min(Number(url.searchParams.get('dias') ?? 7), 31)
    if (!origen || !destino || !FECHA.test(desde)) {
      return error(400, 'DATOS_INVALIDOS', 'Indica origen, destino y fecha inicial.')
    }
    const resultado: DisponibilidadDia[] = Array.from({ length: dias }, (_, i) => {
      const fecha = dayjs(desde).add(i, 'day').format('YYYY-MM-DD')
      const viajes = viajesDelDia(origen, destino, fecha).map(resumenViaje)
      return { fecha, viajes: viajes.length, conSillas: viajes.filter((v) => v.sillasLibres > 0).length }
    })
    return HttpResponse.json(resultado)
  }),

  http.get(`${API}/viajes/:id`, async ({ params }) => {
    await latencia()
    const viaje = db.viajes.find((v) => v.id === params.id)
    if (!viaje) return error(404, 'NO_ENCONTRADO', 'Este viaje no existe.')
    return HttpResponse.json(resumenViaje(viaje))
  }),

  http.get(`${API}/viajes/:id/sillas`, async ({ params }) => {
    await latencia()
    const viaje = db.viajes.find((v) => v.id === params.id)
    if (!viaje) return error(404, 'NO_ENCONTRADO', 'Este viaje no existe.')
    const bus = db.buses.find((b) => b.id === viaje.busId)!
    const mapa: MapaSillas = { viajeId: viaje.id, capacidad: bus.capacidad, ocupadas: sillasOcupadas(viaje) }
    return HttpResponse.json(mapa)
  }),
]
