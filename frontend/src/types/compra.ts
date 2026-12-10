import type { ViajeResumen } from './viajes'

export type EstadoReserva = 'activa' | 'pagada' | 'expirada' | 'liberada'

export type MetodoPagoPendiente = 'PSE' | 'TARJETA'

export interface DetallePagoPendiente {
  idPago: string
  codigoCompra: string
  metodo: MetodoPagoPendiente
  urlPasarela?: string | null
  expiraEn?: string
  total?: number
  idViaje?: string
  reservaId?: string
}

export interface PagoPendienteResumen {
  idPago: string
  codigoCompra: string
  idViaje: string
  origen: string
  destino: string
  fechaSalida: string
  sillas: number[]
  total: number
  metodo: MetodoPagoPendiente
  estado: 'PENDIENTE'
  urlPasarela: string | null
  creadoEn: string
  expiraEn: string
}

export interface CancelarPagoPendienteRespuesta {
  accion: 'CANCELADO' | 'APROBADO'
  codigoCompra?: string
  liberado?: boolean
  mensaje: string
}

export interface Reserva {
  id: string
  viajeId: string
  sillas: number[]
  creadaEn: string
  expiraEn: string
  estado: EstadoReserva
  detalles?: Record<string, unknown>
  pagoPendiente?: Record<string, unknown>
}

export interface Pasajero {
  silla: number
  nombre: string
  documento: string
}

export type MetodoPago = 'tarjeta' | 'pse'

export interface DatosTarjeta {
  numero: string
  nombre: string
  /** MM/AA */
  vence: string
  cvv: string
  cuotas: number
}

export interface DatosPse {
  banco: string
  tipoPersona: 'natural' | 'juridica'
}

export interface PagoSolicitud {
  reservaId: string
  pasajeros: Pasajero[]
  metodo: MetodoPago
  tarjeta?: DatosTarjeta
  pse?: DatosPse
}

export type EstadoPago = 'aprobado' | 'rechazado' | 'pendiente'

export interface Pago {
  id: string
  estado: EstadoPago
  compraId?: string
  mensaje?: string
  redirectUrl?: string
}

export interface Tiquete {
  id: string
  /** Contenido del código QR */
  codigo: string
  silla: number
  pasajero: { nombre: string; documento: string }
}

export interface Compra {
  id: string
  viaje: ViajeResumen
  tiquetes: Tiquete[]
  total: number
  metodoPago: MetodoPago
  creadaEn: string
  estado: 'activa' | 'cancelada'
  canceladaEn?: string
  reembolso?: { porcentaje: number; valor: number }
}
