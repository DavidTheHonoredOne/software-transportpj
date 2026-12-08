import type { CSSProperties } from 'react'
import { distribuirSillas } from '@/lib/distribucionSillas'

/** Tamaño de silla y separación según la cantidad: más grandes en buses pequeños. */
function medidas(capacidad: number) {
  if (capacidad <= 12) return { silla: 34, separacion: 6, letra: 12 }
  if (capacidad <= 24) return { silla: 30, separacion: 6, letra: 11 }
  if (capacidad <= 48) return { silla: 26, separacion: 5, letra: 10 }
  return { silla: 22, separacion: 4, letra: 9 }
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

/**
 * Dibujo del bus visto desde arriba mientras se registra: frente arriba (conductor a la izquierda,
 * puerta a la derecha), filas 2 + 2 con el pasillo del ancho de una silla. Ancho fijo y centrado;
 * si hay muchas filas, las sillas tienen su propio scroll.
 */
export function VistaPreviaSillas({ capacidad }: { capacidad: number }) {
  const filas = distribuirSillas(capacidad)
  const { silla, separacion, letra } = medidas(capacidad)
  const resumen = `${plural(capacidad, 'silla', 'sillas')} · ${plural(filas.length, 'fila', 'filas')} · 2 + 2`

  const rejilla: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: `repeat(5, ${silla}px)`,
    gap: separacion,
    justifyContent: 'center',
  }

  const dibujarSilla = (n: number | null, clave: string) =>
    n === null ? (
      <span key={clave} style={{ height: silla }} />
    ) : (
      <span
        key={clave}
        className="flex items-center justify-center rounded-md border border-[#98a2b3] bg-white font-bold text-oscuro shadow-[inset_0_-3px_0_#e4e7ec]"
        style={{ height: silla, fontSize: letra }}
      >
        {n}
      </span>
    )

  return (
    <figure className="flex flex-col items-center" aria-label={`Vista previa del bus: ${resumen}`}>
      <div
        className="w-[240px] overflow-hidden rounded-t-[44px] rounded-b-[14px] border-2 border-[#d0d5dd] bg-[#f2f4f7]"
        aria-hidden="true"
      >
        {/* Frente del bus */}
        <div className="flex items-end justify-between border-b-2 border-dashed border-[#d0d5dd] px-5 pt-5 pb-2">
          <div className="flex flex-col items-center gap-0.5">
            <svg viewBox="0 0 24 24" className="size-6 text-[#667085]" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="2" />
              <path d="M3.5 10.5h6.6M13.9 10.5h6.6M12 14v6.9" />
            </svg>
            <span className="text-[9px] font-bold tracking-wider text-gris">CONDUCTOR</span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <span className="h-6 w-7 rounded-t-md border-2 border-b-0 border-[#667085]" />
            <span className="text-[9px] font-bold tracking-wider text-gris">PUERTA</span>
          </div>
        </div>

        {/* Sillas: 2 + pasillo + 2 */}
        <div className="max-h-[360px] overflow-y-auto px-3 py-3">
          <div style={rejilla}>
            {filas.map((f, i) => [
              ...f.izquierda.map((n, j) => dibujarSilla(n, `${i}-i${j}`)),
              <span key={`${i}-p`} />,
              ...f.derecha.map((n, j) => dibujarSilla(n, `${i}-d${j}`)),
            ])}
          </div>
        </div>
      </div>
      <figcaption className="mt-2 text-[13px] font-semibold text-gris">{resumen}</figcaption>
    </figure>
  )
}
