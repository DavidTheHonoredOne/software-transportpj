import { etiquetaDia, sumarDias } from '../tablero'

interface NavegacionDiaProps {
  /** Día mostrado (YYYY-MM-DD) o vacío si el formulario tiene una fecha inválida */
  fecha: string
  hoy: string
  onCambiar: (fecha: string) => void
}

/** "‹ Hoy · mar 8 dic ›": cambia el día del tablero y del formulario. No deja ir a días pasados. */
export function NavegacionDia({ fecha, hoy, onCambiar }: NavegacionDiaProps) {
  const base = fecha || hoy
  const enHoy = base <= hoy
  const flecha =
    'flex h-10 w-10 items-center justify-center text-oscuro transition-colors duration-150 hover:bg-fondo disabled:cursor-not-allowed disabled:text-apagado disabled:hover:bg-transparent motion-reduce:transition-none'

  return (
    <div className="flex flex-wrap items-center gap-2">
      {fecha !== hoy && (
        <button
          type="button"
          onClick={() => onCambiar(hoy)}
          className="h-10 rounded-campo px-3 text-sm font-semibold text-azul transition-colors duration-150 hover:bg-azul-claro motion-reduce:transition-none"
        >
          Volver a hoy
        </button>
      )}
      <div className="flex items-center overflow-hidden rounded-campo border border-borde bg-white">
        <button
          type="button"
          className={`${flecha} border-r border-borde`}
          aria-label="Día anterior"
          disabled={enHoy}
          onClick={() => onCambiar(sumarDias(base, -1))}
        >
          <span aria-hidden="true" className="text-xl leading-none">‹</span>
        </button>
        <span className="min-w-[150px] px-3 text-center text-sm font-bold text-oscuro" aria-live="polite">
          {fecha ? etiquetaDia(fecha, hoy) : 'Elige una fecha'}
        </span>
        <button
          type="button"
          className={`${flecha} border-l border-borde`}
          aria-label="Día siguiente"
          onClick={() => onCambiar(sumarDias(base, 1))}
        >
          <span aria-hidden="true" className="text-xl leading-none">›</span>
        </button>
      </div>
    </div>
  )
}
