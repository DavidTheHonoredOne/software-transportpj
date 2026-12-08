import type { EstadoViaje } from '@/types'
import type { TonoEstado } from './InsigniaEstado'

export const ESTADOS_VIAJE: Record<EstadoViaje, { texto: string; plural: string; tono: TonoEstado }> = {
  programado: { texto: 'Programado', plural: 'Programados', tono: 'azul' },
  en_curso: { texto: 'En curso', plural: 'En curso', tono: 'naranja' },
  finalizado: { texto: 'Finalizado', plural: 'Finalizados', tono: 'gris' },
  cancelado: { texto: 'Cancelado', plural: 'Cancelados', tono: 'rojo' },
}
