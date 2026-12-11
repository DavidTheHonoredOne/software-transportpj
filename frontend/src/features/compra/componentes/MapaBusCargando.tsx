import { distribuirSillas } from '@/lib/distribucionSillas'

/** Capacidad de referencia para dibujar el esqueleto mientras llega la real. */
const CAPACIDAD_ESQUELETO = 40

/** Esqueleto con la forma del mapa del bus: misma caja, encabezado y filas 2 + 2 de sillas. */
export function MapaBusCargando() {
  const filas = distribuirSillas(CAPACIDAD_ESQUELETO)
  const casilla = (n: number | null) => (
    <span key={n} className={`size-[42px] rounded-[10px] ${n === null ? '' : 'bg-[#e4e7ec]'}`} />
  )
  return (
    <output aria-label="Cargando el mapa de sillas" className="block rounded-[28px] bg-[#f2f4f7] px-4 pt-5 pb-4">
      <div className="animate-pulse motion-reduce:animate-none" aria-hidden="true">
        <div className="mb-3 flex justify-between">
          <span className="h-3 w-20 rounded bg-[#e4e7ec]" />
          <span className="h-3 w-14 rounded bg-[#e4e7ec]" />
        </div>
        <div className="flex flex-col gap-2">
          {filas.map((fila) => (
            <div key={`${fila.izquierda.join('-')}-${fila.derecha.join('-')}`} className="flex justify-between">
              <div className="flex gap-2">{fila.izquierda.map((item) => casilla(item))}</div>
              <div className="flex gap-2">{fila.derecha.map((item) => casilla(item))}</div>
            </div>
          ))}
        </div>
      </div>
    </output>
  )
}
