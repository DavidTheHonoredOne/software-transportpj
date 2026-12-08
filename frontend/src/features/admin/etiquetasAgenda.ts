import { horaLegible } from './utilidades'

/** "Cúcuta" → "CUC", "Puerto Santander" → "PUE" */
export const abreviarCiudad = (ciudad: string) =>
  ciudad
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase()

/** 870 → "2:30" (sin a. m./p. m., para bloques angostos) */
const horaCorta = (minutos: number) => horaLegible(minutos % (24 * 60)).replace(/ [ap]\. m\.$/, '')

/** "2:30–4:45" */
export const rangoCorto = (inicio: number, fin: number) => `${horaCorta(inicio)}–${horaCorta(fin)}`

/** "2:30 p. m. – 4:45 p. m." */
export const rangoLargo = (inicio: number, fin: number) => `${horaLegible(inicio % (24 * 60))} – ${horaLegible(fin % (24 * 60))}`

let lienzo: CanvasRenderingContext2D | null | undefined

/** Ancho en píxeles de un texto con la fuente indicada (estimado si no hay canvas). */
export function medirTexto(texto: string, fuente: string): number {
  if (lienzo === undefined) lienzo = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  if (!lienzo) return texto.length * 7
  lienzo.font = fuente
  return lienzo.measureText(texto).width
}

export interface EtiquetaBloque {
  titulo: string | null
  detalle: string | null
}

const FUENTE_TITULO = '700 12px Manrope, ui-sans-serif, system-ui, sans-serif'
const FUENTE_DETALLE = '500 11px Manrope, ui-sans-serif, system-ui, sans-serif'
/** Relleno horizontal del bloque (px-2) más un pequeño margen */
const RELLENO = 20

/**
 * Elige qué escribir en un bloque de la agenda según su ancho, sin cortar texto:
 * ruta completa → "PAM → CUC" → solo "2:30–4:45" → nada (queda el tooltip).
 */
export function etiquetaParaAncho(
  anchoPx: number,
  { origen, destino, inicio, fin, titulo }: { origen: string; destino: string; inicio: number; fin: number; titulo?: string },
): EtiquetaBloque {
  const util = anchoPx - RELLENO
  const cabe = (t: string, fuente = FUENTE_TITULO) => medirTexto(t, fuente) <= util
  const completa = titulo ?? `${origen} → ${destino}`
  const abreviada = titulo ?? `${abreviarCiudad(origen)} → ${abreviarCiudad(destino)}`
  const largo = rangoLargo(inicio, fin)
  const corto = rangoCorto(inicio, fin)

  const principal = cabe(completa) ? completa : cabe(abreviada) ? abreviada : null
  if (principal) {
    const detalle = cabe(largo, FUENTE_DETALLE) ? largo : cabe(corto, FUENTE_DETALLE) ? corto : null
    return { titulo: principal, detalle }
  }
  return { titulo: cabe(corto) ? corto : null, detalle: null }
}
