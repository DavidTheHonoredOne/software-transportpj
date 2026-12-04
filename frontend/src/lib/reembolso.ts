import type { PorcentajeReembolso } from '@/types'

/**
 * Regla 4 del negocio: más de 24 h → 90 %, entre 24 h y 2 h → 50 %, menos de 2 h → 0 %.
 * El backend es la fuente de verdad; esto solo sirve para mostrar avisos en listas.
 */
export function porcentajeReembolso(minutosParaSalida: number): PorcentajeReembolso {
  if (minutosParaSalida > 24 * 60) return 90
  if (minutosParaSalida >= 2 * 60) return 50
  return 0
}
