export type FiltroCompras = 'proximos' | 'pasados' | 'cancelados'

export type PestanaMisTiquetes = FiltroCompras | 'pendientes'

export type PorcentajeReembolso = 90 | 50 | 0

export interface CotizacionReembolso {
  pagado: number
  porcentaje: PorcentajeReembolso
  valor: number
  minutosParaSalida: number
}
