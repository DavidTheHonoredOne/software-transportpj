interface EsqueletoListaProps {
  filas?: number
  /** `tarjetas`: rejilla de 2 columnas (flota); `filas`: lista vertical (rutas, agenda). */
  forma?: 'filas' | 'tarjetas'
}

/** Bloques grises con pulso mientras cargan las listas del panel admin. */
export function EsqueletoLista({ filas = 3, forma = 'filas' }: EsqueletoListaProps) {
  const contenedor = forma === 'tarjetas' ? 'grid gap-4 sm:grid-cols-2' : 'flex flex-col gap-3'
  const alto = forma === 'tarjetas' ? 'h-[118px]' : 'h-14'
  return (
    <div className={contenedor} aria-hidden="true">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className={`${alto} animate-pulse motion-reduce:animate-none rounded-tarjeta border border-borde bg-fondo`} />
      ))}
    </div>
  )
}
