import type { ViajeResumen } from './viajes'

export type EstadoReserva = 'activa' | 'pagada' | 'expirada' | 'liberada'

export interface Reserva {
  id: string
  viajeId: string
  sillas: number[]
  creadaEn: string
  expiraEn: string
  estado: EstadoReserva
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
