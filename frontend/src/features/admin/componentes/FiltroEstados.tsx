export interface OpcionFiltro<T extends string> {
  id: T
  texto: string
  cantidad?: number
}

interface FiltroEstadosProps<T extends string> {
  etiqueta: string
  opciones: OpcionFiltro<T>[]
  valor: T
  onCambiar: (valor: T) => void
}

/** Pastillas de filtro (Todos, Programados…). La activa va oscura; cambia solo color. */
export function FiltroEstados<T extends string>({ etiqueta, opciones, valor, onCambiar }: FiltroEstadosProps<T>) {
  return (
    <div role="group" aria-label={etiqueta} className="flex flex-wrap gap-2">
      {opciones.map((o) => {
        const activa = o.id === valor
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={activa}
            onClick={() => onCambiar(o.id)}
            className={`inline-flex h-10 items-center gap-2 rounded-campo border px-3.5 text-sm font-bold transition-colors duration-200 ${
              activa ? 'border-oscuro bg-oscuro text-white' : 'border-borde bg-white text-oscuro hover:bg-fondo'
            }`}
          >
            {o.texto}
            {o.cantidad !== undefined && (
              <span
                className={`min-w-5 rounded-full px-1.5 text-xs leading-5 ${
                  activa ? 'bg-white/20 text-white' : 'bg-[#f2f4f7] text-gris'
                }`}
              >
                {o.cantidad}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
