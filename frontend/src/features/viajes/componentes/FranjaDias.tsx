import { dayjs, hoyIso } from '@/lib/fechas'

interface FranjaDiasProps {
  /** YYYY-MM-DD */
  fecha: string
  onElegir: (fecha: string) => void
}

/** 7 días alrededor de la fecha elegida, sin días pasados. */
export function FranjaDias({ fecha, onElegir }: FranjaDiasProps) {
  const hoy = dayjs(hoyIso())
  const inicio = dayjs.max(hoy, dayjs(fecha).subtract(3, 'day'))
  const dias = Array.from({ length: 7 }, (_, i) => inicio.add(i, 'day'))

  return (
    <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Elegir día">
      {dias.map((d) => {
        const iso = d.format('YYYY-MM-DD')
        const activo = iso === fecha
        return (
          <button
            key={iso}
            type="button"
            onClick={() => onElegir(iso)}
            aria-pressed={activo}
            aria-label={d.format('dddd D [de] MMMM')}
            className={`flex h-[62px] w-[66px] shrink-0 flex-col items-center justify-center rounded-campo border transition-colors ${
              activo ? 'border-azul bg-azul text-white' : 'border-borde bg-white text-oscuro hover:border-azul'
            }`}
          >
            <span className={`text-xs font-semibold uppercase ${activo ? 'text-white/90' : 'text-gris'}`}>
              {d.format('ddd').replace('.', '')}
            </span>
            <span className="text-lg leading-tight font-bold">{d.date()}</span>
          </button>
        )
      })}
    </div>
  )
}
