import { dayjs } from '@/lib/fechas'
import { useAhora } from './useAhora'

/** Segundos que le quedan a la reserva (0 si ya venció, null si no hay reserva). */
export function useSegundosRestantes(expiraEn: string | undefined): number | null {
  const ahora = useAhora()
  if (!expiraEn) return null
  return Math.max(0, Math.floor(dayjs(expiraEn).valueOf() / 1000) - ahora)
}

/** "8:54" */
export function formatearReloj(segundos: number): string {
  return `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`
}
