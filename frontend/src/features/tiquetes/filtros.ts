import type { FiltroCompras, PestanaMisTiquetes } from '@/types'

export const filtrosCompras: { valor: FiltroCompras; etiqueta: string }[] = [
  { valor: 'proximos', etiqueta: 'Próximos' },
  { valor: 'pasados', etiqueta: 'Pasados' },
  { valor: 'cancelados', etiqueta: 'Cancelados' },
]

export const pestanasMisTiquetes: { valor: PestanaMisTiquetes; etiqueta: string }[] = [
  { valor: 'proximos', etiqueta: 'Próximos' },
  { valor: 'pendientes', etiqueta: 'Pagos pendientes' },
  { valor: 'pasados', etiqueta: 'Pasados' },
  { valor: 'cancelados', etiqueta: 'Cancelados' },
]

export const esFiltro = (v: string | null): v is FiltroCompras => filtrosCompras.some((f) => f.valor === v)

export const esPestanaMisTiquetes = (v: string | null): v is PestanaMisTiquetes =>
  pestanasMisTiquetes.some((p) => p.valor === v)
