import { enBogota } from '@/lib/fechas'

export type Franja = 'madrugada' | 'manana' | 'tarde' | 'noche'

export const franjas: { id: Franja; texto: string }[] = [
  { id: 'madrugada', texto: 'Madrugada (antes de 6 a. m.)' },
  { id: 'manana', texto: 'Mañana (6 a. m. – 12 m.)' },
  { id: 'tarde', texto: 'Tarde (12 m. – 6 p. m.)' },
  { id: 'noche', texto: 'Noche (después de 6 p. m.)' },
]

export function franjaDe(salidaIso: string): Franja {
  const h = enBogota(salidaIso).hour()
  if (h < 6) return 'madrugada'
  if (h < 12) return 'manana'
  if (h < 18) return 'tarde'
  return 'noche'
}
