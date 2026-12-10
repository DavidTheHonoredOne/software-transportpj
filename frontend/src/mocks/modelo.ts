import type {
  Bus,
  Conductor,
  DatosPse,
  EstadoPago,
  EstadoReserva,
  MetodoPago,
  Pasajero,
  Ruta,
  Usuario,
} from '@/types'

/**
 * Registros de la "base de datos" en memoria del backend falso.
 * Son internos de los mocks: las pantallas nunca los ven, solo ven lo que devuelve la API.
 */
export interface UsuarioDb extends Usuario {
  contrasena: string
}

export interface ViajeDb {
  id: string
  rutaId: string
  /** ISO */
  salida: string
  busId: string
  conductorId: string
  /** Sillas vendidas (no incluye reservas en curso) */
  vendidas: number[]
  /** Admin v2: lo canceló la empresa */
  cancelado?: boolean
}

/** Bus guardado: `estado` solo guarda lo que pone el admin (el resto se calcula). */
export interface BusDb extends Omit<Bus, 'estado' | 'proximoViaje'> {
  estado: 'disponible' | 'mantenimiento' | 'inactivo'
  /** Admin v2: eliminado (se conserva para el historial de viajes) */
  eliminado?: boolean
}

export interface ConductorDb extends Omit<Conductor, 'estado' | 'viajesHoy' | 'proximoViaje'> {
  /** Admin v2: inactivo puesto por el admin */
  inactivo?: boolean
  eliminado?: boolean
}

export interface ReservaDb {
  id: string
  usuarioId: string
  viajeId: string
  sillas: number[]
  creadaEn: string
  expiraEn: string
  estado: EstadoReserva
}

export interface PagoDb {
  id: string
  reservaId: string
  usuarioId: string
  estado: EstadoPago
  metodo: MetodoPago
  pasajeros: Pasajero[]
  pse?: DatosPse
  /** Momento en que un pago pendiente (PSE) pasa a aprobado */
  resuelveEn?: string
  compraId?: string
  mensaje?: string
}

export interface CompraDb {
  id: string
  usuarioId: string
  viajeId: string
  pasajeros: Pasajero[]
  total: number
  metodoPago: MetodoPago
  creadaEn: string
  estado: 'activa' | 'cancelada'
  canceladaEn?: string
  reembolso?: { porcentaje: number; valor: number }
}

export interface TokenRecuperacion {
  token: string
  correo: string
  expiraEn: string
  usado: boolean
}

export interface DatosDb {
  /** Día (YYYY-MM-DD) en que se generó la semilla */
  generadaEl: string
  usuarios: UsuarioDb[]
  rutas: Ruta[]
  buses: BusDb[]
  conductores: ConductorDb[]
  viajes: ViajeDb[]
  reservas: ReservaDb[]
  pagos: PagoDb[]
  compras: CompraDb[]
  tokensRecuperacion: TokenRecuperacion[]
  consecutivoCompra: number
}
