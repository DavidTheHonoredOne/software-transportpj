import dayjs from 'dayjs'
import { http, HttpResponse } from 'msw'
import type {
  Bus,
  BusDatos,
  Conductor,
  ConductorDatos,
  DetallesCruce,
  ProgramarViajeDatos,
  Ruta,
  RutaDatos,
  ViajeAdmin,
} from '@/types'
import { db, guardar } from '../db'
import type { ViajeDb } from '../modelo'
import { buscarRuta, mismaCiudad } from '../servicios'
import { API, autenticarAdmin, error, latencia, nuevoId } from '../utils'

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/
const HORA_REGEX = /^\d{2}:\d{2}$/

function toViajeAdmin(viaje: ViajeDb): ViajeAdmin {
  const ruta = buscarRuta(viaje.rutaId)!
  const bus = db.buses.find((b) => b.id === viaje.busId)!
  const conductor = db.conductores.find((c) => c.id === viaje.conductorId)!
  return {
    id: viaje.id,
    rutaId: ruta.id,
    origen: ruta.origen,
    destino: ruta.destino,
    salida: viaje.salida,
    llegada: dayjs(viaje.salida).add(ruta.duracionMin, 'minute').format(),
    busId: bus.id,
    busNumero: bus.numero,
    conductorId: conductor.id,
    conductorNombre: `${conductor.nombres} ${conductor.apellidos}`,
  }
}

function validarRutaDatos(datos: Partial<RutaDatos>): Record<string, string> {
  const detalles: Record<string, string> = {}
  if (!datos.origen?.trim()) detalles.origen = 'Indica la ciudad de origen.'
  if (!datos.destino?.trim()) detalles.destino = 'Indica la ciudad de destino.'
  if (datos.origen?.trim() && datos.destino?.trim() && mismaCiudad(datos.origen, datos.destino)) {
    detalles.destino = 'El destino debe ser distinto al origen.'
  }
  if (!Number.isInteger(datos.duracionMin) || (datos.duracionMin ?? 0) <= 0) {
    detalles.duracionMin = 'La duración debe ser mayor que cero.'
  }
  if (typeof datos.precio !== 'number' || !Number.isFinite(datos.precio) || datos.precio <= 0) {
    detalles.precio = 'El precio debe ser mayor que cero.'
  }
  return detalles
}

function intervaloViaje(viaje: ViajeDb) {
  const ruta = buscarRuta(viaje.rutaId)
  const inicio = dayjs(viaje.salida)
  const fin = inicio.add(ruta?.duracionMin ?? 0, 'minute')
  return { inicio, fin }
}

function seCruzan(aInicio: dayjs.Dayjs, aFin: dayjs.Dayjs, bInicio: dayjs.Dayjs, bFin: dayjs.Dayjs) {
  return aInicio.isBefore(bFin) && bInicio.isBefore(aFin)
}

function construirDetallesCruce(
  conflicto: ViajeDb,
  salida: dayjs.Dayjs,
  llegada: dayjs.Dayjs,
): DetallesCruce {
  const intervaloConflicto = intervaloViaje(conflicto)
  const solapados = db.viajes.filter((v) => {
    const iv = intervaloViaje(v)
    return seCruzan(iv.inicio, iv.fin, salida, llegada)
  })
  const busesOcupados = new Set(solapados.map((v) => v.busId))
  const conductoresOcupados = new Set(solapados.map((v) => v.conductorId))

  return {
    conflicto: {
      viajeId: conflicto.id,
      salida: conflicto.salida,
      llegada: intervaloConflicto.fin.format(),
    },
    busesLibres: db.buses
      .filter((b) => b.estado !== 'mantenimiento' && !busesOcupados.has(b.id))
      .map((b) => ({ id: b.id, numero: b.numero })),
    conductoresLibres: db.conductores
      .filter((c) => !conductoresOcupados.has(c.id))
      .map((c) => ({ id: c.id, nombre: `${c.nombres} ${c.apellidos}` })),
  }
}

export const adminHandlers = [
  http.get(`${API}/admin/rutas`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    return HttpResponse.json(db.rutas)
  }),

  http.post(`${API}/admin/rutas`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const datos = (await request.json()) as Partial<RutaDatos>
    const detalles = validarRutaDatos(datos)
    if (Object.keys(detalles).length > 0) {
      return error(400, 'DATOS_INVALIDOS', 'Revisa los datos de la ruta.', detalles)
    }
    const origen = datos.origen!.trim()
    const destino = datos.destino!.trim()
    if (db.rutas.some((r) => mismaCiudad(r.origen, origen) && mismaCiudad(r.destino, destino))) {
      return error(409, 'RUTA_DUPLICADA', 'Ya existe una ruta con ese origen y destino.')
    }
    const nueva: Ruta = {
      id: nuevoId('r'),
      origen,
      destino,
      duracionMin: datos.duracionMin!,
      precio: Math.round(datos.precio!),
      activa: datos.activa ?? true,
    }
    db.rutas.push(nueva)
    guardar()
    return HttpResponse.json(nueva, { status: 201 })
  }),

  http.put(`${API}/admin/rutas/:id`, async ({ request, params }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const ruta = db.rutas.find((r) => r.id === params.id)
    if (!ruta) return error(404, 'NO_ENCONTRADO', 'La ruta no existe.')

    const datos = (await request.json()) as Partial<RutaDatos>
    const detalles = validarRutaDatos(datos)
    if (Object.keys(detalles).length > 0) {
      return error(400, 'DATOS_INVALIDOS', 'Revisa los datos de la ruta.', detalles)
    }
    const origen = datos.origen!.trim()
    const destino = datos.destino!.trim()
    if (db.rutas.some((r) => r.id !== ruta.id && mismaCiudad(r.origen, origen) && mismaCiudad(r.destino, destino))) {
      return error(409, 'RUTA_DUPLICADA', 'Ya existe una ruta con ese origen y destino.')
    }
    ruta.origen = origen
    ruta.destino = destino
    ruta.duracionMin = datos.duracionMin!
    ruta.precio = Math.round(datos.precio!)
    if (typeof datos.activa === 'boolean') {
      ruta.activa = datos.activa
    }
    guardar()
    return HttpResponse.json(ruta)
  }),

  http.get(`${API}/admin/buses`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const ahora = dayjs()
    const busesEnViaje = new Set(
      db.viajes
        .filter((v) => {
          const { inicio, fin } = intervaloViaje(v)
          return !ahora.isBefore(inicio) && ahora.isBefore(fin)
        })
        .map((v) => v.busId),
    )
    const respuesta: Bus[] = db.buses.map((b) => ({
      ...b,
      estado: b.estado === 'mantenimiento' ? 'mantenimiento' : busesEnViaje.has(b.id) ? 'en_viaje' : 'disponible',
    }))
    return HttpResponse.json(respuesta)
  }),

  http.post(`${API}/admin/buses`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const datos = (await request.json()) as Partial<BusDatos>
    const detalles: Record<string, string> = {}
    if (!datos.numero?.trim()) detalles.numero = 'Indica el número del bus.'
    if (!datos.placa?.trim()) detalles.placa = 'Indica la placa del bus.'
    if (!Number.isInteger(datos.capacidad) || (datos.capacidad ?? 0) <= 0) {
      detalles.capacidad = 'La capacidad debe ser mayor que cero.'
    }
    if (Object.keys(detalles).length > 0) {
      return error(400, 'DATOS_INVALIDOS', 'Revisa los datos del bus.', detalles)
    }

    const numero = datos.numero!.trim()
    const placa = datos.placa!.trim().toUpperCase()
    if (
      db.buses.some(
        (b) => b.numero.toLowerCase() === numero.toLowerCase() || b.placa.toUpperCase() === placa,
      )
    ) {
      return error(409, 'BUS_DUPLICADO', 'Ya existe un bus con ese número o placa.')
    }
    const nuevo: Bus = {
      id: nuevoId('b'),
      numero,
      placa,
      capacidad: datos.capacidad!,
      distribucion: '2+2',
      estado: 'disponible',
    }
    db.buses.push(nuevo)
    guardar()
    return HttpResponse.json(nuevo, { status: 201 })
  }),

  http.get(`${API}/admin/conductores`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const ahora = dayjs()
    const hoy = ahora.format('YYYY-MM-DD')
    const enViaje = new Set(
      db.viajes
        .filter((v) => {
          const { inicio, fin } = intervaloViaje(v)
          return !ahora.isBefore(inicio) && ahora.isBefore(fin)
        })
        .map((v) => v.conductorId),
    )
    const viajesHoy = new Map<string, number>()
    for (const v of db.viajes) {
      if (dayjs(v.salida).format('YYYY-MM-DD') === hoy) {
        viajesHoy.set(v.conductorId, (viajesHoy.get(v.conductorId) ?? 0) + 1)
      }
    }
    const respuesta: Conductor[] = db.conductores.map((c) => ({
      ...c,
      estado: enViaje.has(c.id) ? 'en_viaje' : 'disponible',
      viajesHoy: viajesHoy.get(c.id) ?? 0,
    }))
    return HttpResponse.json(respuesta)
  }),

  http.post(`${API}/admin/conductores`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const datos = (await request.json()) as Partial<ConductorDatos>
    const detalles: Record<string, string> = {}
    if (!datos.nombres?.trim()) detalles.nombres = 'Indica los nombres del conductor.'
    if (!datos.apellidos?.trim()) detalles.apellidos = 'Indica los apellidos del conductor.'
    if (!datos.licencia?.trim()) detalles.licencia = 'Indica la licencia de conducción.'
    if (Object.keys(detalles).length > 0) {
      return error(400, 'DATOS_INVALIDOS', 'Revisa los datos del conductor.', detalles)
    }

    const base = {
      id: nuevoId('c'),
      nombres: datos.nombres!.trim(),
      apellidos: datos.apellidos!.trim(),
      licencia: datos.licencia!.trim(),
    }
    db.conductores.push(base)
    guardar()
    const respuesta: Conductor = { ...base, estado: 'disponible', viajesHoy: 0 }
    return HttpResponse.json(respuesta, { status: 201 })
  }),

  http.get(`${API}/admin/viajes`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const fecha = new URL(request.url).searchParams.get('fecha') || dayjs().format('YYYY-MM-DD')
    if (!FECHA_REGEX.test(fecha)) {
      return error(400, 'DATOS_INVALIDOS', 'La fecha debe tener formato YYYY-MM-DD.')
    }
    const lista = db.viajes
      .filter((v) => dayjs(v.salida).format('YYYY-MM-DD') === fecha)
      .sort((a, b) => a.salida.localeCompare(b.salida))
      .map(toViajeAdmin)
    return HttpResponse.json(lista)
  }),

  http.post(`${API}/admin/viajes`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const datos = (await request.json()) as Partial<ProgramarViajeDatos>
    const detalles: Record<string, string> = {}
    if (!datos.rutaId) detalles.rutaId = 'Elige una ruta.'
    if (!datos.fecha || !FECHA_REGEX.test(datos.fecha)) detalles.fecha = 'Indica la fecha.'
    if (!datos.hora || !HORA_REGEX.test(datos.hora)) detalles.hora = 'Indica la hora.'
    if (!datos.busId) detalles.busId = 'Elige un bus.'
    if (!datos.conductorId) detalles.conductorId = 'Elige un conductor.'
    if (Object.keys(detalles).length > 0) {
      return error(400, 'DATOS_INVALIDOS', 'Revisa los datos para programar el viaje.', detalles)
    }

    const ruta = buscarRuta(datos.rutaId!)
    if (!ruta) return error(404, 'NO_ENCONTRADO', 'La ruta seleccionada no existe.')
    if (!ruta.activa) return error(400, 'DATOS_INVALIDOS', 'No se puede programar un viaje en una ruta inactiva.')

    const bus = db.buses.find((b) => b.id === datos.busId)
    if (!bus) return error(404, 'NO_ENCONTRADO', 'El bus seleccionado no existe.')
    if (bus.estado === 'mantenimiento') {
      return error(400, 'DATOS_INVALIDOS', 'El bus seleccionado está en mantenimiento.')
    }

    const conductor = db.conductores.find((c) => c.id === datos.conductorId)
    if (!conductor) return error(404, 'NO_ENCONTRADO', 'El conductor seleccionado no existe.')

    const salida = dayjs(`${datos.fecha}T${datos.hora}`)
    const llegada = salida.add(ruta.duracionMin, 'minute')
    if (!salida.isAfter(dayjs())) {
      return error(400, 'DATOS_INVALIDOS', 'La fecha y hora de salida ya pasaron.')
    }

    const cruceBus = db.viajes.find((v) => {
      if (v.busId !== bus.id) return false
      const iv = intervaloViaje(v)
      return seCruzan(iv.inicio, iv.fin, salida, llegada)
    })
    if (cruceBus) {
      return error(
        409,
        'CRUCE_BUS',
        'El bus seleccionado ya tiene un viaje en ese horario.',
        construirDetallesCruce(cruceBus, salida, llegada) as unknown as Record<string, unknown>,
      )
    }

    const cruceConductor = db.viajes.find((v) => {
      if (v.conductorId !== conductor.id) return false
      const iv = intervaloViaje(v)
      return seCruzan(iv.inicio, iv.fin, salida, llegada)
    })
    if (cruceConductor) {
      return error(
        409,
        'CRUCE_CONDUCTOR',
        'El conductor seleccionado ya tiene un viaje en ese horario.',
        construirDetallesCruce(cruceConductor, salida, llegada) as unknown as Record<string, unknown>,
      )
    }

    const nuevo: ViajeDb = {
      id: nuevoId('v'),
      rutaId: ruta.id,
      salida: salida.format(),
      busId: bus.id,
      conductorId: conductor.id,
      vendidas: [],
    }
    db.viajes.push(nuevo)
    guardar()
    return HttpResponse.json(toViajeAdmin(nuevo), { status: 201 })
  }),
]
