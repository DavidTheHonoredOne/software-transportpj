export interface Ruta {
  id: string
  origen: string
  destino: string
  duracionMin: number
  precio: number
  activa: boolean
}

export interface ViajeResumen {
  id: string
  rutaId: string
  origen: string
  destino: string
  /** ISO 8601 */
  salida: string
  /** ISO 8601 */
  llegada: string
  duracionMin: number
  precio: number
  busNumero: string
  capacidad: number
  sillasLibres: number
}

export interface DisponibilidadDia {
  /** YYYY-MM-DD */
  fecha: string
  viajes: number
  conSillas: number
}

export interface MapaSillas {
  viajeId: string
  capacidad: number
  ocupadas: number[]
}

export interface BusquedaViajes {
  origen: string
  destino: string
  /** YYYY-MM-DD */
  fecha: string
}
