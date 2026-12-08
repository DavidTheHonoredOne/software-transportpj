import type { EstadoBus, EstadoConductor } from '@/types'
import type { TonoEstado } from './InsigniaEstado'

export const ESTADOS_BUS: Record<EstadoBus, { texto: string; tono: TonoEstado }> = {
  disponible: { texto: 'Disponible', tono: 'verde' },
  con_viaje: { texto: 'Con viaje asignado', tono: 'azul' },
  en_viaje: { texto: 'En viaje', tono: 'naranja' },
  mantenimiento: { texto: 'Mantenimiento', tono: 'ambar' },
  inactivo: { texto: 'Inactivo', tono: 'gris' },
}

export const ESTADOS_CONDUCTOR: Record<EstadoConductor, { texto: string; tono: TonoEstado }> = {
  disponible: { texto: 'Disponible', tono: 'verde' },
  con_viaje: { texto: 'Con viaje asignado', tono: 'azul' },
  en_viaje: { texto: 'En viaje', tono: 'naranja' },
  inactivo: { texto: 'Inactivo', tono: 'gris' },
}
