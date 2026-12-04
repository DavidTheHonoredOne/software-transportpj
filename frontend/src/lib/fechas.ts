import dayjs from 'dayjs'
import minMax from 'dayjs/plugin/minMax'
import 'dayjs/locale/es'

dayjs.extend(minMax)
dayjs.locale('es')

export { dayjs }

const capitalizar = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

/** "6:30 a. m." */
export function formatearHora(iso: string): string {
  const d = dayjs(iso)
  const sufijo = d.hour() < 12 ? 'a. m.' : 'p. m.'
  return `${d.format('h:mm')} ${sufijo}`
}

/** "Mié 2 dic" */
export function formatearFechaCorta(iso: string): string {
  const d = dayjs(iso)
  return `${capitalizar(d.format('ddd').replace('.', ''))} ${d.date()} ${d.format('MMM').replace('.', '')}`
}

/** "miércoles 2 de diciembre" */
export function formatearFechaLarga(iso: string): string {
  return dayjs(iso).format('dddd D [de] MMMM')
}

/** "2 h 15 min" */
export function formatearDuracion(minutos: number): string {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** "YYYY-MM-DD" de hoy */
export const hoyIso = () => dayjs().format('YYYY-MM-DD')
