import dayjs from 'dayjs'
import { http, HttpResponse } from 'msw'
import type {
  Bus,
  BusDatos,
  Conductor,
  ConductorDatos,
  DetallesCruce,
  EstadoBusManual,
  EstadoConductorManual,
  EstadoViaje,
  ProgramarViajeDatos,
  ProximoViaje,
  Ruta,
  RutaDatos,
  ViajeAdmin,
} from '@/types'
import { db, guardar } from '../db'
import type { BusDb, ConductorDb, ViajeDb } from '../modelo'
import { buscarRuta, mismaCiudad } from '../servicios'
import { API, autenticarAdmin, error, latencia, nuevoId } from '../utils'

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/
const HORA_REGEX = /^\d{2}:\d{2}$/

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

// ── Cálculos de estado (Admin v2) ──

const viajesVigentes = () => db.viajes.filter((v) => !v.cancelado)
const hoyIso = () => dayjs().format('YYYY-MM-DD')

function estadoViaje(viaje: ViajeDb): EstadoViaje {
  if (viaje.cancelado) return 'cancelado'
  const { inicio, fin } = intervaloViaje(viaje)
  const ahora = dayjs()
  if (ahora.isBefore(inicio)) return 'programado'
  return ahora.isBefore(fin) ? 'en_curso' : 'finalizado'
}

/** Próximo viaje que aún no sale (de cualquier día). */
function proximoViaje(filtro: (v: ViajeDb) => boolean): ProximoViaje | null {
  const ahora = dayjs()
  const siguiente = viajesVigentes()
    .filter((v) => filtro(v) && dayjs(v.salida).isAfter(ahora))
    .sort((a, b) => a.salida.localeCompare(b.salida))[0]
  if (!siguiente) return null
  const ruta = buscarRuta(siguiente.rutaId)!
  return { viajeId: siguiente.id, salida: siguiente.salida, origen: ruta.origen, destino: ruta.destino }
}

/** en_viaje si está rodando ahora; con_viaje si tiene un viaje que sale hoy; si no, disponible. */
function estadoCalculado(filtro: (v: ViajeDb) => boolean): 'en_viaje' | 'con_viaje' | 'disponible' {
  const ahora = dayjs()
  const suyos = viajesVigentes().filter(filtro)
  if (
    suyos.some((v) => {
      const { inicio, fin } = intervaloViaje(v)
      return !ahora.isBefore(inicio) && ahora.isBefore(fin)
    })
  ) {
    return 'en_viaje'
  }
  const hoy = hoyIso()
  if (suyos.some((v) => dayjs(v.salida).isAfter(ahora) && dayjs(v.salida).format('YYYY-MM-DD') === hoy)) {
    return 'con_viaje'
  }
  return 'disponible'
}

const tieneViajesProgramados = (filtro: (v: ViajeDb) => boolean) =>
  viajesVigentes().some((v) => filtro(v) && dayjs(v.salida).isAfter(dayjs()))

/** Tiene un viaje rodando ahora mismo (ya salió y aún no llega). */
const estaEnRuta = (filtro: (v: ViajeDb) => boolean) => estadoCalculado(filtro) === 'en_viaje'

function busPublico(b: BusDb): Bus {
  const filtro = (v: ViajeDb) => v.busId === b.id
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { eliminado, ...resto } = b
  return {
    ...resto,
    estado: b.estado === 'disponible' ? estadoCalculado(filtro) : b.estado,
    proximoViaje: proximoViaje(filtro),
  }
}

function conductorPublico(c: ConductorDb): Conductor {
  const filtro = (v: ViajeDb) => v.conductorId === c.id
  const hoy = hoyIso()
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { inactivo, eliminado, ...resto } = c
  return {
    ...resto,
    estado: inactivo ? 'inactivo' : estadoCalculado(filtro),
    viajesHoy: viajesVigentes().filter((v) => filtro(v) && dayjs(v.salida).format('YYYY-MM-DD') === hoy).length,
    proximoViaje: proximoViaje(filtro),
  }
}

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
    estado: estadoViaje(viaje),
    busPlaca: bus.placa,
    capacidad: bus.capacidad,
    sillasVendidas: viaje.vendidas.length,
  }
}

function construirDetallesCruce(conflicto: ViajeDb, salida: dayjs.Dayjs, llegada: dayjs.Dayjs): DetallesCruce {
  const intervaloConflicto = intervaloViaje(conflicto)
  const solapados = viajesVigentes().filter((v) => {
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
      .filter((b) => !b.eliminado && b.estado === 'disponible' && !busesOcupados.has(b.id))
      .map((b) => ({ id: b.id, numero: b.numero })),
    conductoresLibres: db.conductores
      .filter((c) => !c.eliminado && !c.inactivo && !conductoresOcupados.has(c.id))
      .map((c) => ({ id: c.id, nombre: `${c.nombres} ${c.apellidos}` })),
  }
}

const PLACA_REGEX = /^[A-Z]{3}-\d{3}$/
const DOCUMENTO_REGEX = /^\d{6,10}$/
const TELEFONO_REGEX = /^3\d{9}$/
const LICENCIAS = ['C1', 'C2', 'C3']

/** Valida los datos de un conductor. `documento` (cédula) y `telefono` (celular) son opcionales, como en el backend real. */
function validarConductor(datos: Partial<ConductorDatos>, idActual?: string) {
  const detalles: Record<string, string> = {}
  if (!datos.nombres?.trim()) detalles.nombres = 'Indica los nombres del conductor.'
  if (!datos.apellidos?.trim()) detalles.apellidos = 'Indica los apellidos del conductor.'
  if (!datos.licencia?.trim()) detalles.licencia = 'Indica la licencia de conducción.'
  else if (!LICENCIAS.includes(datos.licencia.trim().toUpperCase())) detalles.licencia = 'Elige una categoría válida.'
  if (datos.documento && !DOCUMENTO_REGEX.test(datos.documento)) detalles.documento = 'La cédula debe tener de 6 a 10 números.'
  if (datos.telefono && !TELEFONO_REGEX.test(datos.telefono)) detalles.telefono = 'El celular debe tener 10 números y empezar por 3.'
  if (Object.keys(detalles).length > 0) {
    return error(400, 'DATOS_INVALIDOS', 'Revisa los datos del conductor.', detalles)
  }
  if (datos.documento && db.conductores.some((c) => !c.eliminado && c.id !== idActual && c.documento === datos.documento)) {
    return error(409, 'CONDUCTOR_DUPLICADO', 'Ya existe un conductor con esa cédula.')
  }
  return null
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

  // ── Buses ──
  http.get(`${API}/admin/buses`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    return HttpResponse.json(db.buses.filter((b) => !b.eliminado).map(busPublico))
  }),

  http.post(`${API}/admin/buses`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const datos = (await request.json()) as Partial<BusDatos>
    const detalles: Record<string, string> = {}
    const placa = datos.placa?.trim().toUpperCase() ?? ''
    if (!datos.numero?.trim()) detalles.numero = 'Indica el número del bus.'
    if (!placa) detalles.placa = 'Indica la placa del bus.'
    else if (!PLACA_REGEX.test(placa)) detalles.placa = 'La placa debe tener 3 letras y 3 números (ABC-123).'
    if (!Number.isInteger(datos.capacidad) || (datos.capacidad ?? 0) < 1 || (datos.capacidad ?? 0) > 100) {
      detalles.capacidad = 'De 1 a 100 sillas'
    }
    if (Object.keys(detalles).length > 0) {
      return error(400, 'DATOS_INVALIDOS', 'Revisa los datos del bus.', detalles)
    }

    const numero = datos.numero!.trim()
    if (
      db.buses.some(
        (b) => !b.eliminado && (b.numero.toLowerCase() === numero.toLowerCase() || b.placa.toUpperCase() === placa),
      )
    ) {
      return error(409, 'BUS_DUPLICADO', 'Ya existe un bus con ese número o placa.')
    }
    const nuevo: BusDb = {
      id: nuevoId('b'),
      numero,
      placa,
      capacidad: datos.capacidad!,
      distribucion: '2+2',
      estado: 'disponible',
    }
    db.buses.push(nuevo)
    guardar()
    return HttpResponse.json(busPublico(nuevo), { status: 201 })
  }),

  http.patch(`${API}/admin/buses/:id/estado`, async ({ request, params }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const bus = db.buses.find((b) => b.id === params.id && !b.eliminado)
    if (!bus) return error(404, 'NO_ENCONTRADO', 'El bus no existe.')
    const { estado } = (await request.json()) as { estado: EstadoBusManual }
    if (!['disponible', 'mantenimiento', 'inactivo'].includes(estado)) {
      return error(400, 'DATOS_INVALIDOS', 'Estado no válido.')
    }
    if (estado !== 'disponible') {
      const delBus = (v: ViajeDb) => v.busId === bus.id
      if (estaEnRuta(delBus)) {
        return error(409, 'BUS_EN_RUTA', `El bus N.º ${bus.numero} está en ruta. Espera a que termine el viaje.`)
      }
      if (tieneViajesProgramados(delBus)) {
        return error(
          409,
          'BUS_CON_VIAJES_PROGRAMADOS',
          `El bus N.º ${bus.numero} tiene viajes programados. Cancélalos o cámbiales el bus primero.`,
        )
      }
    }
    bus.estado = estado
    guardar()
    // Misma forma que el backend real: sin proximoViaje.
    const { id, numero, placa, capacidad, distribucion, estado: estadoPublico } = busPublico(bus)
    return HttpResponse.json({ id, numero, placa, capacidad, distribucion, estado: estadoPublico })
  }),

  http.delete(`${API}/admin/buses/:id`, async ({ request, params }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const bus = db.buses.find((b) => b.id === params.id && !b.eliminado)
    if (!bus) return error(404, 'NO_ENCONTRADO', 'El bus no existe.')
    if (tieneViajesProgramados((v) => v.busId === bus.id)) {
      return error(409, 'BUS_CON_VIAJES', 'No se puede eliminar: el bus tiene viajes programados.')
    }
    bus.eliminado = true
    guardar()
    return new HttpResponse(null, { status: 204 })
  }),

  // ── Conductores ──
  http.get(`${API}/admin/conductores`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    return HttpResponse.json(db.conductores.filter((c) => !c.eliminado).map(conductorPublico))
  }),

  http.post(`${API}/admin/conductores`, async ({ request }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const datos = (await request.json()) as Partial<ConductorDatos>
    const invalido = validarConductor(datos)
    if (invalido) return invalido

    const nuevo: ConductorDb = {
      id: nuevoId('c'),
      nombres: datos.nombres!.trim(),
      apellidos: datos.apellidos!.trim(),
      licencia: datos.licencia!.trim().toUpperCase(),
      documento: datos.documento || undefined,
      telefono: datos.telefono || undefined,
    }
    db.conductores.push(nuevo)
    guardar()
    return HttpResponse.json(conductorPublico(nuevo), { status: 201 })
  }),

  http.put(`${API}/admin/conductores/:id`, async ({ request, params }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const conductor = db.conductores.find((c) => c.id === params.id && !c.eliminado)
    if (!conductor) return error(404, 'NO_ENCONTRADO', 'El conductor no existe.')
    const datos = (await request.json()) as Partial<ConductorDatos>
    const invalido = validarConductor(datos, conductor.id)
    if (invalido) return invalido
    conductor.nombres = datos.nombres!.trim()
    conductor.apellidos = datos.apellidos!.trim()
    conductor.licencia = datos.licencia!.trim().toUpperCase()
    conductor.documento = datos.documento || conductor.documento
    conductor.telefono = datos.telefono || conductor.telefono
    guardar()
    return HttpResponse.json(conductorPublico(conductor))
  }),

  http.patch(`${API}/admin/conductores/:id/estado`, async ({ request, params }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const conductor = db.conductores.find((c) => c.id === params.id && !c.eliminado)
    if (!conductor) return error(404, 'NO_ENCONTRADO', 'El conductor no existe.')
    const { estado } = (await request.json()) as { estado: EstadoConductorManual }
    if (!['disponible', 'inactivo'].includes(estado)) return error(400, 'DATOS_INVALIDOS', 'Estado no válido.')
    if (estado === 'inactivo') {
      const delConductor = (v: ViajeDb) => v.conductorId === conductor.id
      const nombre = `${conductor.nombres} ${conductor.apellidos}`
      if (estaEnRuta(delConductor)) {
        return error(409, 'CONDUCTOR_EN_RUTA', `${nombre} está en ruta. Espera a que termine el viaje.`)
      }
      if (tieneViajesProgramados(delConductor)) {
        return error(
          409,
          'CONDUCTOR_CON_VIAJES_PROGRAMADOS',
          `${nombre} tiene viajes programados. Cancélalos o cámbiales el conductor primero.`,
        )
      }
    }
    conductor.inactivo = estado === 'inactivo'
    guardar()
    // Misma forma que el backend real: sin documento, telefono ni proximoViaje.
    const { id, nombres, apellidos, licencia, estado: estadoPublico, viajesHoy } = conductorPublico(conductor)
    return HttpResponse.json({ id, nombres, apellidos, licencia, estado: estadoPublico, viajesHoy })
  }),

  http.delete(`${API}/admin/conductores/:id`, async ({ request, params }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const conductor = db.conductores.find((c) => c.id === params.id && !c.eliminado)
    if (!conductor) return error(404, 'NO_ENCONTRADO', 'El conductor no existe.')
    if (tieneViajesProgramados((v) => v.conductorId === conductor.id)) {
      return error(409, 'CONDUCTOR_CON_VIAJES', 'No se puede eliminar: el conductor tiene viajes programados.')
    }
    conductor.eliminado = true
    guardar()
    return new HttpResponse(null, { status: 204 })
  }),

  // ── Viajes ──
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

  http.post(`${API}/admin/viajes/:id/cancelar`, async ({ request, params }) => {
    await latencia()
    const admin = autenticarAdmin(request)
    if (admin instanceof Response) return admin
    const viaje = db.viajes.find((v) => v.id === params.id)
    if (!viaje) return error(404, 'NO_ENCONTRADO', 'El viaje no existe.')
    if (estadoViaje(viaje) !== 'programado') {
      return error(409, 'VIAJE_NO_CANCELABLE', 'Solo se pueden cancelar viajes que aún no han salido.')
    }
    viaje.cancelado = true
    // La empresa cancela: las compras activas se cancelan con reembolso del 100 % (propuesta).
    const ahora = dayjs().format()
    for (const compra of db.compras.filter((c) => c.viajeId === viaje.id && c.estado === 'activa')) {
      compra.estado = 'cancelada'
      compra.canceladaEn = ahora
      compra.reembolso = { porcentaje: 100, valor: compra.total }
    }
    for (const reserva of db.reservas.filter((r) => r.viajeId === viaje.id && r.estado === 'activa')) {
      reserva.estado = 'liberada'
    }
    viaje.vendidas = []
    guardar()
    return HttpResponse.json(toViajeAdmin(viaje))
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

    const bus = db.buses.find((b) => b.id === datos.busId && !b.eliminado)
    if (!bus) return error(404, 'NO_ENCONTRADO', 'El bus seleccionado no existe.')
    if (bus.estado === 'mantenimiento') {
      return error(400, 'DATOS_INVALIDOS', 'El bus seleccionado está en mantenimiento.')
    }
    if (bus.estado === 'inactivo') return error(400, 'DATOS_INVALIDOS', 'El bus seleccionado está inactivo.')

    const conductor = db.conductores.find((c) => c.id === datos.conductorId && !c.eliminado)
    if (!conductor) return error(404, 'NO_ENCONTRADO', 'El conductor seleccionado no existe.')
    if (conductor.inactivo) {
      return error(400, 'DATOS_INVALIDOS', 'El conductor seleccionado está inactivo.')
    }

    const salida = dayjs(`${datos.fecha}T${datos.hora}`)
    const llegada = salida.add(ruta.duracionMin, 'minute')
    if (!salida.isAfter(dayjs())) {
      return error(400, 'DATOS_INVALIDOS', 'La fecha y hora de salida ya pasaron.')
    }

    const cruceBus = viajesVigentes().find((v) => {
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

    const cruceConductor = viajesVigentes().find((v) => {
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
