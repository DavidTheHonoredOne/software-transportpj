import { dayjs, enBogota, formatearHora, hoyIso, ZONA_COLOMBIA } from '@/lib/fechas'
import type { EstadoViaje, ProximoViaje, ViajeAdmin } from '@/types'

/** Estado del viaje: el que manda el backend (Admin v2) o, si no llega, el calculado por la hora. */
export function estadoDeViaje(v: ViajeAdmin, ahora = dayjs()): EstadoViaje {
  if (v.estado) return v.estado
  if (ahora.isBefore(dayjs(v.salida))) return 'programado'
  return ahora.isBefore(dayjs(v.llegada)) ? 'en_curso' : 'finalizado'
}

/** "Hoy · 2:30 p. m.", "Mañana · 6:00 a. m." o "lun 14 dic · 6:00 a. m." */
export function formatearCuando(iso: string): string {
  const fecha = enBogota(iso).format('YYYY-MM-DD')
  const hoy = hoyIso()
  const manana = dayjs.tz(hoy, ZONA_COLOMBIA).add(1, 'day').format('YYYY-MM-DD')
  const dia = fecha === hoy ? 'Hoy' : fecha === manana ? 'Mañana' : enBogota(iso).format('ddd D MMM').replace('.', '')
  return `${dia} · ${formatearHora(iso)}`
}

export const textoProximoViaje = (p: ProximoViaje) => `${p.origen} → ${p.destino}`

/** Minutos desde medianoche (hora de Colombia) de un instante ISO. */
export function minutosDelDia(iso: string): number {
  const d = enBogota(iso)
  return d.hour() * 60 + d.minute()
}

/** "06:15" → 375 */
export const minutosDeHora = (hora: string) => {
  const [h, m] = hora.split(':').map(Number)
  return h * 60 + m
}

/** 375 → "6:15 p. m." / "6:15 a. m." */
export function horaLegible(minutos: number): string {
  const h = Math.floor(minutos / 60) % 24
  const m = minutos % 60
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`
}

/** Días que faltan para una fecha YYYY-MM-DD (negativo si ya pasó). */
export function diasHasta(fecha: string): number {
  return dayjs.tz(fecha, ZONA_COLOMBIA).diff(dayjs.tz(hoyIso(), ZONA_COLOMBIA), 'day')
}

/** Placa mientras se escribe: solo letras/números, mayúsculas y guion tras la 3.ª letra (abc123 → ABC-123). */
export function formatearPlaca(valor: string): string {
  const limpio = valor.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const letras = limpio.slice(0, 3).replace(/[^A-Z]/g, '')
  if (letras.length < 3) return letras
  const numeros = limpio.slice(3).replace(/[^0-9]/g, '').slice(0, 3)
  // Sin números aún no se pone el guion: así se puede borrar hacia atrás sin que reaparezca.
  return numeros ? `${letras}-${numeros}` : letras
}

export const PLACA_VALIDA = /^[A-Z]{3}-\d{3}$/

export const CAPACIDAD_MIN = 20
export const CAPACIDAD_MAX = 45
