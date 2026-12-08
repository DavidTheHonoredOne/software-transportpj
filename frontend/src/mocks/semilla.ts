import dayjs, { type Dayjs } from 'dayjs'
import type { Ruta } from '@/types'
import type { BusDb, CompraDb, ConductorDb, DatosDb, UsuarioDb, ViajeDb } from './modelo'

/** Silla que SIEMPRE responde 409 al reservar (prueba de "silla ocupada"). */
export const SILLA_SIEMPRE_OCUPADA = 11
export const CAPACIDAD = 40

const usuarios: UsuarioDb[] = [
  {
    id: 'u-cliente',
    nombres: 'Sowil',
    apellidos: 'Vargas',
    correo: 'cliente@kamino.test',
    contrasena: 'Cliente123',
    tipoDocumento: 'CC',
    numeroDocumento: '1090000001',
    celular: '3000000001',
    rol: 'cliente',
  },
  {
    id: 'u-admin',
    nombres: 'Ana',
    apellidos: 'Díaz',
    correo: 'admin@kamino.test',
    contrasena: 'Admin1234',
    tipoDocumento: 'CC',
    numeroDocumento: '1090000002',
    celular: '3000000002',
    rol: 'admin',
  },
]

const rutas: Ruta[] = [
  { id: 'r-pam-cuc', origen: 'Pamplona', destino: 'Cúcuta', duracionMin: 135, precio: 35000, activa: true },
  { id: 'r-pam-bga', origen: 'Pamplona', destino: 'Bucaramanga', duracionMin: 270, precio: 55000, activa: true },
  { id: 'r-cuc-pam', origen: 'Cúcuta', destino: 'Pamplona', duracionMin: 135, precio: 35000, activa: true },
  { id: 'r-bga-pam', origen: 'Bucaramanga', destino: 'Pamplona', duracionMin: 270, precio: 55000, activa: true },
  { id: 'r-cuc-bga', origen: 'Cúcuta', destino: 'Bucaramanga', duracionMin: 360, precio: 65000, activa: true },
  { id: 'r-bga-cuc', origen: 'Bucaramanga', destino: 'Cúcuta', duracionMin: 360, precio: 65000, activa: true },
  { id: 'r-pam-bog', origen: 'Pamplona', destino: 'Bogotá', duracionMin: 660, precio: 120000, activa: false },
]

/** Horas de salida por ruta. Pamplona → Bucaramanga no opera los domingos (prueba de "sin viajes"). */
const horarios: Record<string, string[]> = {
  'r-pam-cuc': ['04:30', '06:30', '10:00', '14:30', '19:00'],
  'r-cuc-pam': ['05:00', '09:00', '13:00', '17:30'],
  'r-pam-bga': ['05:30', '11:00', '16:00'],
  'r-bga-pam': ['06:00', '12:30', '17:00'],
  'r-cuc-bga': ['09:00', '15:00'],
  'r-bga-cuc': ['07:00', '14:00'],
}

const numerosBus = ['214', '131', '097', '108', '152', '063', '175', '220', '089', '301', '256', '118']

const buses: BusDb[] = numerosBus.map((numero, i) => ({
  id: `b-${numero}`,
  numero,
  placa: `${['TPK', 'SXM', 'WFN', 'UVR'][i % 4]}-${numero}`,
  capacidad: CAPACIDAD,
  distribucion: '2+2',
  estado: numero === '108' ? 'mantenimiento' : numero === '301' ? 'inactivo' : 'disponible',
}))

const nombresConductores = [
  ['Carlos', 'Pérez'],
  ['Marta', 'Gómez'],
  ['Jorge', 'Díaz'],
  ['Luz', 'Ortega'],
  ['Andrés', 'Mora'],
  ['Paula', 'Ríos'],
  ['Diego', 'Suárez'],
  ['Sandra', 'León'],
  ['Hernán', 'Castro'],
  ['Rosa', 'Jaimes'],
  ['Iván', 'Parra'],
  ['Nubia', 'Rincón'],
]

const conductores: ConductorDb[] = nombresConductores.map(([nombres, apellidos], i) => ({
  id: `c-${i + 1}`,
  nombres,
  apellidos,
  licencia: i === 1 ? 'C3' : 'C2',
  cedula: `${1090123456 + i * 1111}`,
  // Marta Gómez: licencia por vencer (21 días). Nubia Rincón: vencida → inactiva automática.
  licenciaVence: dayjs()
    .add(i === 1 ? 21 : i === 11 ? -10 : 400 + i * 30, 'day')
    .format('YYYY-MM-DD'),
  celular: `31${i % 10} 555 01${String(i + 1).padStart(2, '0')}`,
}))

const licenciaVigente = (c: ConductorDb) => !c.licenciaVence || c.licenciaVence >= dayjs().format('YYYY-MM-DD')

/** Número pseudoaleatorio estable a partir de un texto (los datos no cambian entre recargas). */
function hash(texto: string): number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function sillasVendidas(viajeId: string, cantidad: number): number[] {
  const disponibles = Array.from({ length: CAPACIDAD }, (_, i) => i + 1).filter(
    (n) => n !== SILLA_SIEMPRE_OCUPADA,
  )
  let semilla = hash(viajeId)
  const elegidas: number[] = []
  const objetivo = Math.min(cantidad, disponibles.length)
  while (elegidas.length < objetivo) {
    semilla = (Math.imul(semilla, 1103515245) + 12345) >>> 0
    const idx = semilla % disponibles.length
    elegidas.push(disponibles.splice(idx, 1)[0])
  }
  return elegidas.sort((a, b) => a - b)
}

function ocupacion(viajeId: string, rutaId: string, hora: string): number[] {
  if (rutaId === 'r-pam-cuc' && hora === '04:30') {
    return Array.from({ length: CAPACIDAD }, (_, i) => i + 1) // agotado
  }
  if (rutaId === 'r-pam-cuc' && hora === '10:00') return sillasVendidas(viajeId, CAPACIDAD - 4) // quedan 4 libres, una es la 11 (409)
  return sillasVendidas(viajeId, hash(`${viajeId}-n`) % 24)
}

interface Intervalo {
  inicio: Dayjs
  fin: Dayjs
}
const seCruzan = (a: Intervalo, b: Intervalo) => a.inicio.isBefore(b.fin) && b.inicio.isBefore(a.fin)

/** Asigna bus y conductor libres (regla 3: sin cruces de horario). */
function crearPlanificador() {
  const agendaBus = new Map<string, Intervalo[]>()
  const agendaConductor = new Map<string, Intervalo[]>()
  const libre = (agenda: Map<string, Intervalo[]>, id: string, i: Intervalo) =>
    !(agenda.get(id) ?? []).some((o) => seCruzan(o, i))
  const ocupar = (agenda: Map<string, Intervalo[]>, id: string, i: Intervalo) =>
    agenda.set(id, [...(agenda.get(id) ?? []), i])

  return (salida: Dayjs, duracionMin: number, desplazamiento: number) => {
    const intervalo = { inicio: salida, fin: salida.add(duracionMin, 'minute') }
    const disponibles = buses.filter((b) => b.estado === 'disponible')
    const habilitados = conductores.filter(licenciaVigente)
    const n = disponibles.length
    const bus = Array.from({ length: n }, (_, k) => disponibles[(k + desplazamiento) % n]).find((b) =>
      libre(agendaBus, b.id, intervalo),
    )
    const conductor = Array.from(
      { length: habilitados.length },
      (_, k) => habilitados[(k + desplazamiento) % habilitados.length],
    ).find((c) => libre(agendaConductor, c.id, intervalo))
    if (!bus || !conductor) return null
    ocupar(agendaBus, bus.id, intervalo)
    ocupar(agendaConductor, conductor.id, intervalo)
    return { busId: bus.id, conductorId: conductor.id }
  }
}

const redondear5 = (d: Dayjs) => d.minute(Math.ceil(d.minute() / 5) * 5).second(0).millisecond(0)

export function crearSemilla(): DatosDb {
  const ahora = dayjs()
  const hoy = ahora.startOf('day')
  const planificar = crearPlanificador()
  const viajes: ViajeDb[] = []
  const ruta = (id: string) => rutas.find((r) => r.id === id)!

  const agregarViaje = (rutaId: string, salida: Dayjs, id: string, vendidas: number[]) => {
    const asignado = planificar(salida, ruta(rutaId).duracionMin, viajes.length)
    if (!asignado) return null
    const viaje: ViajeDb = { id, rutaId, salida: salida.format(), vendidas, ...asignado }
    viajes.push(viaje)
    return viaje
  }

  // Viajes de demostración para probar el reembolso del 50 % y del 0 % (relativos a la hora actual).
  const salida50 = redondear5(ahora.add(12, 'hour'))
  const salida0 = redondear5(ahora.add(90, 'minute'))
  const demo50 = agregarViaje('r-cuc-pam', salida50, `v-demo-50-${salida50.format('YYYYMMDDHHmm')}`, [7, 8])
  const demo0 = agregarViaje('r-pam-cuc', salida0, `v-demo-0-${salida0.format('YYYYMMDDHHmm')}`, [15])

  for (let dia = -10; dia <= 14; dia++) {
    const fecha = hoy.add(dia, 'day')
    for (const [rutaId, horas] of Object.entries(horarios)) {
      if (rutaId === 'r-pam-bga' && fecha.day() === 0) continue
      for (const hora of horas) {
        const [h, m] = hora.split(':').map(Number)
        const salida = fecha.hour(h).minute(m)
        const id = `v-${rutaId.slice(2)}-${fecha.format('YYYYMMDD')}-${hora.replace(':', '')}`
        agregarViaje(rutaId, salida, id, ocupacion(id, rutaId, hora))
      }
    }
  }

  // Compras del usuario de prueba: una por cada pestaña y por cada tramo de reembolso.
  const buscar = (rutaId: string, dia: number, hora: string) =>
    viajes.find((v) => v.rutaId === rutaId && v.salida === hoy.add(dia, 'day').hour(+hora.slice(0, 2)).minute(+hora.slice(3)).format())
  let consecutivo = 100
  const compras: CompraDb[] = []
  const comprar = (
    viaje: ViajeDb | null | undefined,
    pasajeros: { silla: number; nombre: string; documento: string }[],
    extra: Partial<CompraDb> = {},
  ) => {
    if (!viaje) return
    for (const p of pasajeros) if (!viaje.vendidas.includes(p.silla)) viaje.vendidas.push(p.silla)
    if (extra.estado === 'cancelada') viaje.vendidas = viaje.vendidas.filter((s) => !pasajeros.some((p) => p.silla === s))
    compras.push({
      id: `TR-${String(++consecutivo).padStart(6, '0')}`,
      usuarioId: 'u-cliente',
      viajeId: viaje.id,
      pasajeros,
      total: ruta(viaje.rutaId).precio * pasajeros.length,
      metodoPago: 'tarjeta',
      creadaEn: dayjs(viaje.salida).subtract(5, 'day').format(),
      estado: 'activa',
      ...extra,
    })
  }

  const familia = [
    { silla: 9, nombre: 'Ana María Rojas', documento: '1094824821' },
    { silla: 10, nombre: 'Luis Rojas', documento: '1094821190' },
  ]
  comprar(buscar('r-pam-cuc', 2, '06:30'), familia) // reembolso 90 %
  comprar(buscar('r-cuc-bga', 12, '09:00'), [{ silla: 22, nombre: 'Sowil Vargas', documento: '1090000001' }])
  comprar(demo50, [{ silla: 3, nombre: 'Sowil Vargas', documento: '1090000001' }]) // 50 %
  comprar(demo0, [{ silla: 5, nombre: 'Sowil Vargas', documento: '1090000001' }]) // 0 %
  comprar(buscar('r-bga-pam', -5, '12:30'), [{ silla: 14, nombre: 'Sowil Vargas', documento: '1090000001' }])
  comprar(buscar('r-pam-cuc', -8, '14:30'), familia)
  comprar(buscar('r-pam-bga', 6, '11:00'), [{ silla: 18, nombre: 'Sowil Vargas', documento: '1090000001' }], {
    estado: 'cancelada',
    canceladaEn: ahora.subtract(1, 'day').format(),
    reembolso: { porcentaje: 90, valor: 49500 },
  })

  return {
    generadaEl: hoy.format('YYYY-MM-DD'),
    usuarios,
    rutas,
    buses,
    conductores,
    viajes,
    reservas: [],
    pagos: [],
    compras,
    tokensRecuperacion: [],
    consecutivoCompra: 122,
  }
}
