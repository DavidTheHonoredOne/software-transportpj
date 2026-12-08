import type { Ruta } from './viajes'

export type RutaDatos = Omit<Ruta, 'id'>

/**
 * `disponible`, `con_viaje` y `en_viaje` los calcula el sistema; `mantenimiento` e `inactivo`
 * los pone el admin. `con_viaje` e `inactivo` son de la propuesta Admin v2 (pendiente backend).
 */
export type EstadoBus = 'disponible' | 'con_viaje' | 'en_viaje' | 'mantenimiento' | 'inactivo'

/** Estados que el admin puede poner a mano (Admin v2). */
export type EstadoBusManual = 'disponible' | 'mantenimiento' | 'inactivo'

/** Próximo viaje programado de un bus o conductor (Admin v2, opcional). */
export interface ProximoViaje {
  viajeId: string
  salida: string
  origen: string
  destino: string
}

export interface Bus {
  id: string
  numero: string
  placa: string
  capacidad: number
  distribucion: '2+2'
  estado: EstadoBus
  /** Admin v2: puede no venir mientras backend no lo implemente. */
  proximoViaje?: ProximoViaje | null
}

export interface BusDatos {
  numero: string
  placa: string
  capacidad: number
}

/** `con_viaje` e `inactivo` son de la propuesta Admin v2. */
export type EstadoConductor = 'disponible' | 'con_viaje' | 'en_viaje' | 'inactivo'

export type EstadoConductorManual = 'disponible' | 'inactivo'

export interface Conductor {
  id: string
  nombres: string
  apellidos: string
  licencia: string
  estado: EstadoConductor
  viajesHoy: number
  /** Admin v2 (opcionales mientras backend no los implemente) */
  cedula?: string
  /** YYYY-MM-DD */
  licenciaVence?: string
  celular?: string
  proximoViaje?: ProximoViaje | null
}

export interface ConductorDatos {
  nombres: string
  apellidos: string
  licencia: string
  /** Admin v2 */
  cedula?: string
  licenciaVence?: string
  celular?: string
}

/** Admin v2: estado de un viaje. */
export type EstadoViaje = 'programado' | 'en_curso' | 'finalizado' | 'cancelado'

export interface ViajeAdmin {
  id: string
  rutaId: string
  origen: string
  destino: string
  salida: string
  llegada: string
  busId: string
  busNumero: string
  conductorId: string
  conductorNombre: string
  /** Admin v2 (opcionales): si no vienen, el frontend calcula el estado por la hora. */
  estado?: EstadoViaje
  busPlaca?: string
  capacidad?: number
  sillasVendidas?: number
}

export interface ProgramarViajeDatos {
  rutaId: string
  /** YYYY-MM-DD */
  fecha: string
  /** HH:mm */
  hora: string
  busId: string
  conductorId: string
}

/** `detalles` de un 409 CRUCE_BUS / CRUCE_CONDUCTOR */
export interface DetallesCruce {
  conflicto: { viajeId: string; salida: string; llegada: string }
  busesLibres: { id: string; numero: string }[]
  conductoresLibres: { id: string; nombre: string }[]
}
