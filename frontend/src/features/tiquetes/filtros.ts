import type { FiltroCompras } from '@/types'

export const filtrosCompras: { valor: FiltroCompras; etiqueta: string }[] = [
  { valor: 'proximos', etiqueta: 'Próximos' },
  { valor: 'pasados', etiqueta: 'Pasados' },
  { valor: 'cancelados', etiqueta: 'Cancelados' },
]

export const esFiltro = (v: string | null): v is FiltroCompras => filtrosCompras.some((f) => f.valor === v)
