import { distribuirSillas } from '@/lib/distribucionSillas'

/** Dibujo pequeño de las sillas del bus mientras se registra (filas 2 + 2). */
export function VistaPreviaSillas({ capacidad }: { capacidad: number }) {
  const filas = distribuirSillas(capacidad)
  const silla = (n: number | null, i: number) =>
    n === null ? (
      <span key={`v${i}`} className="size-7" />
    ) : (
      <span
        key={n}
        className="flex size-7 items-center justify-center rounded-md border border-[#98a2b3] bg-white text-[10px] font-bold text-oscuro"
      >
        {n}
      </span>
    )
  return (
    <figure className="rounded-[20px] bg-[#f2f4f7] px-4 pt-3 pb-4" aria-label={`Vista previa: ${capacidad} sillas en filas 2 + 2`}>
      <figcaption className="mb-2 flex justify-between text-[10px] font-bold tracking-wider text-gris">
        <span>CONDUCTOR</span>
        <span>PUERTA</span>
      </figcaption>
      <div className="flex flex-col gap-1.5" aria-hidden="true">
        {filas.map((f, i) => (
          <div key={i} className="flex justify-between">
            <div className="flex gap-1.5">{f.izquierda.map(silla)}</div>
            <div className="flex gap-1.5">{f.derecha.map(silla)}</div>
          </div>
        ))}
      </div>
    </figure>
  )
}
