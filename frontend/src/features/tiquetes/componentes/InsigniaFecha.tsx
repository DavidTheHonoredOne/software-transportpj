import { enBogota } from '@/lib/fechas'

interface InsigniaFechaProps {
  iso: string
  /** El viaje más cercano va en azul sólido. */
  destacada?: boolean
}

/** Cuadro con el mes abreviado y el día: "DIC / 2". */
export function InsigniaFecha({ iso, destacada = false }: InsigniaFechaProps) {
  const fecha = enBogota(iso)
  return (
    <div
      className={`flex size-[60px] shrink-0 flex-col items-center justify-center rounded-[14px] ${
        destacada ? 'bg-azul text-white' : 'bg-azul-claro text-azul'
      }`}
      aria-hidden="true"
    >
      <span className="text-[11px] leading-none font-bold uppercase">{fecha.format('MMM').replace('.', '')}</span>
      <span className="text-[26px] leading-tight font-extrabold">{fecha.date()}</span>
    </div>
  )
}
