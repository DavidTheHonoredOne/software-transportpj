import { horaLegible } from '../utilidades'

interface SugerenciasHoraProps {
  /** Minutos desde medianoche de cada hora sugerida */
  horas: number[]
  onElegir: (minutos: number) => void
}

/** Chips con las próximas horas en que el bus y el conductor elegidos no tienen cruces. */
export function SugerenciasHora({ horas, onElegir }: SugerenciasHoraProps) {
  if (horas.length === 0) {
    return <p className="text-[13px] text-gris">No hay horas libres para este bus y conductor en lo que queda del día.</p>
  }
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Horas libres sugeridas">
      <span className="text-[13px] font-semibold text-gris">Horas libres:</span>
      {horas.map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onElegir(m)}
          title={`Programar a las ${horaLegible(m)}`}
          className="rounded-full bg-verde-claro px-3 py-1 text-xs font-bold text-verde transition-colors duration-150 hover:bg-[#d1fadf] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-azul motion-reduce:transition-none"
        >
          {horaLegible(m)}
        </button>
      ))}
    </div>
  )
}
