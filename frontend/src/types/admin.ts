import type { Ruta } from './viajes'

export type RutaDatos = Omit<Ruta, 'id'>

export type EstadoBus = 'disponible' | 'en_viaje' | 'mantenimiento'

export interface Bus {
  id: string
  numero: string
  placa: string
  capacidad: number
  distribucion: '2+2'
  estado: EstadoBus
}

export interface BusDatos {
  numero: string
  placa: string
  capacidad: number
}

export interface Conductor {
  id: string
  nombres: string
  apellidos: string
  licencia: string
  estado: 'disponible' | 'en_viaje'
  viajesHoy: number
}

export interface ConductorDatos {
  nombres: string
  apellidos: string
  licencia: string
}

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
