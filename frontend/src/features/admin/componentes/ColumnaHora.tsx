import { useLayoutEffect, useRef, type KeyboardEvent } from 'react'

export interface OpcionColumna {
  valor: number
  texto: string
  deshabilitada: boolean
  /** Motivo si está deshabilitada (tooltip) */
  motivo?: string
}

interface ColumnaHoraProps {
  etiqueta: string
  opciones: OpcionColumna[]
  seleccionado: number | null
  onElegir: (valor: number) => void
  /** Al abrir, el foco va a la opción elegida de esta columna */
  enfocarAlAbrir?: boolean
}

/** Una columna del selector de hora (hora, minutos o a. m./p. m.): listbox con flechas y opciones deshabilitadas. */
export function ColumnaHora({ etiqueta, opciones, seleccionado, onElegir, enfocarAlAbrir = false }: ColumnaHoraProps) {
  const listaRef = useRef<HTMLUListElement>(null)

  // Al abrir: deja visible la opción elegida (y le da el foco si corresponde).
  useLayoutEffect(() => {
    const lista = listaRef.current
    const elegida = lista?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!lista || !elegida) return
    lista.scrollTop = elegida.offsetTop - lista.clientHeight / 2 + elegida.clientHeight / 2
    if (enfocarAlAbrir) elegida.focus()
    // Solo al montar: después el usuario controla el scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activa = seleccionado ?? opciones.find((o) => !o.deshabilitada)?.valor ?? null

  const moverFoco = (e: KeyboardEvent<HTMLLIElement>, indice: number) => {
    const pasos: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 }
    if (e.key === 'Home' || e.key === 'End' || e.key in pasos) {
      e.preventDefault()
      const habilitados = opciones.map((o, i) => (o.deshabilitada ? -1 : i)).filter((i) => i >= 0)
      if (habilitados.length === 0) return
      let destino: number
      if (e.key === 'Home') destino = habilitados[0]
      else if (e.key === 'End') destino = habilitados[habilitados.length - 1]
      else {
        const paso = pasos[e.key]
        destino = indice
        do destino += paso
        while (destino >= 0 && destino < opciones.length && opciones[destino].deshabilitada)
        if (destino < 0 || destino >= opciones.length) return
      }
      listaRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[destino]?.focus()
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const opcion = opciones[indice]
      if (!opcion.deshabilitada) onElegir(opcion.valor)
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <p className="px-1 pb-1.5 text-center text-[11px] font-bold tracking-wide text-gris uppercase" aria-hidden="true">
        {etiqueta}
      </p>
      <ul
        ref={listaRef}
        role="listbox"
        aria-label={etiqueta}
        className="relative h-52 overflow-y-auto overscroll-contain rounded-campo bg-fondo p-1 [scrollbar-width:thin]"
      >
        {opciones.map((o, i) => {
          const elegida = o.valor === seleccionado
          return (
            <li
              key={o.valor}
              role="option"
              aria-selected={elegida}
              aria-disabled={o.deshabilitada || undefined}
              tabIndex={o.valor === activa ? 0 : -1}
              title={o.deshabilitada ? o.motivo : undefined}
              onClick={() => !o.deshabilitada && onElegir(o.valor)}
              onKeyDown={(e) => moverFoco(e, i)}
              className={`cursor-pointer rounded-lg px-2 py-1.5 text-center text-sm font-semibold tabular-nums outline-none transition-colors duration-150 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-azul ${
                o.deshabilitada
                  ? 'cursor-not-allowed text-gris-claro line-through'
                  : elegida
                    ? 'bg-azul text-white'
                    : 'text-oscuro hover:bg-azul-claro'
              }`}
            >
              {o.texto}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
