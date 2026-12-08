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
  /** Cédula (solo números). El backend la recibe al crear; se muestra si el GET la devuelve. */
  documento?: string
  /** Celular de 10 dígitos. El backend lo recibe al crear; se muestra si el GET lo devuelve. */
  telefono?: string
  /** Admin v2 (opcional mientras backend no lo implemente) */
  proximoViaje?: ProximoViaje | null
}

export interface ConductorDatos {
  nombres: string
  apellidos: string
  licencia: string
  /** Cédula: solo números, de 6 a 10 */
  documento?: string
  /** Celular: 10 dígitos */
  telefono?: string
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
