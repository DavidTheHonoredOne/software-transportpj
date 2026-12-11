export type PasoCompra = 'sillas' | 'pasajeros' | 'pago'

const pasos: { valor: PasoCompra; etiqueta: string }[] = [
  { valor: 'sillas', etiqueta: 'Sillas' },
  { valor: 'pasajeros', etiqueta: 'Pasajeros' },
  { valor: 'pago', etiqueta: 'Pago' },
]

/** Indicador Sillas → Pasajeros → Pago con una pastilla que se desliza al paso actual. */
export function PasosCompra({ actual }: Readonly<{ actual: PasoCompra }>) {
  const indice = pasos.findIndex((p) => p.valor === actual)
  return (
    <nav aria-label="Pasos de la compra">
      <ol className="relative grid max-w-[420px] grid-cols-3 rounded-campo bg-[#f2f4f7] p-1">
        {/* Columnas iguales: la pastilla mide un tercio y se mueve un ancho propio por paso. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-[9px] bg-white shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(${indice * 100}%)` }}
        />
        {pasos.map((p, i) => {
          const esActual = i === indice
          const hecho = i < indice
          let colorTexto = 'text-gris'
          if (esActual) {
            colorTexto = 'text-oscuro'
          } else if (hecho) {
            colorTexto = 'text-azul'
          }
          return (
            <li
              key={p.valor}
              aria-current={esActual ? 'step' : undefined}
              className={`relative flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${colorTexto}`}
            >
              <span
                aria-hidden="true"
                className={`flex size-5 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                  esActual || hecho ? 'bg-azul text-white' : 'bg-[#d0d5dd] text-oscuro'
                }`}
              >
                {i + 1}
              </span>
              {p.etiqueta}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
