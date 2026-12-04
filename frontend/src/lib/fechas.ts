import dayjs from 'dayjs'
import minMax from 'dayjs/plugin/minMax'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import 'dayjs/locale/es'

dayjs.extend(minMax)
dayjs.extend(utc)
dayjs.extend(timezone)
dayjs.locale('es')

export const ZONA_COLOMBIA = 'America/Bogota'

/** Interpreta fechas `YYYY-MM-DD` o instantes ISO siempre en hora de Colombia (-05:00). */
export function enBogota(iso: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) {
    return dayjs.tz(iso.trim(), ZONA_COLOMBIA)
  }
  return dayjs(iso).tz(ZONA_COLOMBIA)
}

export { dayjs }

const capitalizar = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

/** "6:30 a. m." */
export function formatearHora(iso: string): string {
  const d = enBogota(iso)
  const sufijo = d.hour() < 12 ? 'a. m.' : 'p. m.'
  return `${d.format('h:mm')} ${sufijo}`
}

/** "Mié 2 dic" */
export function formatearFechaCorta(iso: string): string {
  const d = enBogota(iso)
  return `${capitalizar(d.format('ddd').replace('.', ''))} ${d.date()} ${d.format('MMM').replace('.', '')}`
}

/** "miércoles 2 de diciembre" */
export function formatearFechaLarga(iso: string): string {
  return enBogota(iso).format('dddd D [de] MMMM')
}

/** "2 h 15 min" */
export function formatearDuracion(minutos: number): string {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** "YYYY-MM-DD" de hoy en Colombia (-05:00) */
export const hoyIso = () => dayjs().tz(ZONA_COLOMBIA).format('YYYY-MM-DD')
