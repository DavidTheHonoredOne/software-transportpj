import { enBogota, formatearDuracion } from '@/lib/fechas'
import { horaLegible } from './utilidades'

/** Medidas y límites del tablero de disponibilidad (minutos desde medianoche). */
export const HORA_INICIO = 4 * 60
/** La última columna es la de 10 p. m.: la tabla llega hasta las 11 p. m. */
export const HORA_FIN = 23 * 60
/** Los huecos libres y el clic en el tablero se cuentan hasta las 10 p. m. */
export const LIMITE_LIBRE = 22 * 60
export const PX_POR_HORA = 72
export const PX_POR_MIN = PX_POR_HORA / 60
export const ANCHO_NOMBRE = 248
export const ANCHO_PISTA = ((HORA_FIN - HORA_INICIO) / 60) * PX_POR_HORA
/** Hueco mínimo para escribir "Libre …" */
export const HUECO_MIN = 90

/** 4, 5, …, 22 */
export const HORAS = Array.from({ length: (HORA_FIN - HORA_INICIO) / 60 }, (_, i) => HORA_INICIO / 60 + i)

const limitar = (min: number) => Math.min(HORA_FIN, Math.max(HORA_INICIO, min))

/** Posición horizontal en px dentro de la pista */
export const aPx = (min: number) => (limitar(min) - HORA_INICIO) * PX_POR_MIN

/** 14 → "2 p. m." */
export const etiquetaHora = (hora: number) => horaLegible(hora * 60).replace(':00', '')

export interface Intervalo {
  inicio: number
  fin: number
}

/** Huecos de al menos 1,5 h entre las 4 a. m. y las 10 p. m., contando antes del primero y después del último. */
export function huecosLibres(ocupados: Intervalo[]): Intervalo[] {
  const ordenados = [...ocupados].sort((a, b) => a.inicio - b.inicio)
  const huecos: Intervalo[] = []
  let cursor = HORA_INICIO
  for (const o of ordenados) {
    const inicio = Math.min(o.inicio, LIMITE_LIBRE)
    if (inicio - cursor >= HUECO_MIN) huecos.push({ inicio: cursor, fin: inicio })
    cursor = Math.max(cursor, o.fin)
  }
  if (LIMITE_LIBRE - cursor >= HUECO_MIN) huecos.push({ inicio: cursor, fin: LIMITE_LIBRE })
  return huecos
}

/** Parte más larga del hueco que no tapa el viaje nuevo (donde se escribe "Libre …"). */
export function tramoVisible(hueco: Intervalo, tapado: Intervalo | null): Intervalo {
  if (!tapado || tapado.fin <= hueco.inicio || tapado.inicio >= hueco.fin) return hueco
  const antes = { inicio: hueco.inicio, fin: Math.max(hueco.inicio, tapado.inicio) }
  const despues = { inicio: Math.min(hueco.fin, tapado.fin), fin: hueco.fin }
  return antes.fin - antes.inicio >= despues.fin - despues.inicio ? antes : despues
}

/** "Libre 6 h" / "Libre 2 h 30 min" */
export const textoLibre = (h: Intervalo) => `Libre ${formatearDuracion(h.fin - h.inicio)}`

/** "2026-12-08" + 1 → "2026-12-09" */
export const sumarDias = (fecha: string, dias: number) => enBogota(fecha).add(dias, 'day').format('YYYY-MM-DD')

/** "Hoy · mar 8 dic", "Mañana · mié 9 dic" o "jue 10 dic" */
export function etiquetaDia(fecha: string, hoy: string): string {
  const d = enBogota(fecha)
  const corta = `${d.format('ddd').replaceAll('.', '')} ${d.date()} ${d.format('MMM').replaceAll('.', '')}`
  if (fecha === hoy) return `Hoy · ${corta}`
  if (fecha === sumarDias(hoy, 1)) return `Mañana · ${corta}`
  return corta
}

/** "9:00 a 11:15 a. m." o "11:00 a. m. a 1:15 p. m." (y "del día siguiente" si pasa de medianoche) */
export function rangoFrase(inicio: number, fin: number): string {
  const dia = 24 * 60
  const desde = horaLegible(inicio % dia)
  const hasta = horaLegible(fin % dia)
  const mismoPeriodo = fin < dia && desde.slice(-5) === hasta.slice(-5)
  const texto = `${mismoPeriodo ? desde.slice(0, -6) : desde} a ${hasta}`
  return fin >= dia ? `${texto} del día siguiente` : texto
}
