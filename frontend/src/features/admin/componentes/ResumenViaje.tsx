import { formatearDuracion, formatearFechaLarga } from '@/lib/fechas'
import { horaLegible } from '../utilidades'

interface ResumenViajeProps {
  origen?: string
  destino?: string
  fecha: string
  /** Minutos desde medianoche */
  salida: number | null
  duracionMin?: number
  bus?: string
  conductor?: string
}

/** Tarjeta oscura con el resumen del viaje que se va a programar. */
export function ResumenViaje({ origen, destino, fecha, salida, duracionMin, bus, conductor }: ResumenViajeProps) {
  const llegada = salida !== null && duracionMin ? salida + duracionMin : null
  const datos = [
    { titulo: 'Fecha', valor: fecha ? formatearFechaLarga(fecha) : '—' },
    { titulo: 'Duración', valor: duracionMin ? formatearDuracion(duracionMin) : '—' },
    { titulo: 'Bus', valor: bus ?? '—' },
    { titulo: 'Conductor', valor: conductor ?? '—' },
  ]
  return (
    <section aria-labelledby="titulo-resumen" className="relative overflow-hidden rounded-tarjeta bg-oscuro p-6 text-white">
      <svg className="pointer-events-none absolute right-0 bottom-0 h-28 w-56" viewBox="0 0 220 110" aria-hidden="true">
        <path d="M0 105 C 70 100, 120 70, 150 50 S 200 20, 230 5" fill="none" stroke="#3b82f6" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
      </svg>
      <h2 id="titulo-resumen" className="text-xs font-bold tracking-[0.12em] text-gris-claro uppercase">
        Resumen del viaje
      </h2>
      <div className="mt-4 flex items-center gap-4">
        <div>
          <p className="text-[28px] leading-none font-extrabold">{salida !== null ? horaLegible(salida) : '—'}</p>
          <p className="mt-1 text-sm text-[#d0d5dd]">{origen ?? '—'}</p>
        </div>
        <div className="flex flex-1 items-center" aria-hidden="true">
          <span className="size-3.5 rounded-full border-2 border-azul-medio" />
          <span className="flex-1 border-t-2 border-dashed border-white/25" />
          <span className="size-3.5 rounded-full border-2 border-naranja" />
        </div>
        <div className="text-right">
          <p className="text-[28px] leading-none font-extrabold">{llegada !== null ? horaLegible(llegada) : '—'}</p>
          <p className="mt-1 text-sm text-[#d0d5dd]">{destino ?? '—'}</p>
        </div>
      </div>
      <dl className="relative mt-5 grid grid-cols-2 gap-3">
        {datos.map((d) => (
          <div key={d.titulo} className="rounded-campo bg-white/5 px-4 py-3">
            <dt className="text-[11px] font-bold tracking-wider text-gris-claro uppercase">{d.titulo}</dt>
            <dd className="mt-1 truncate text-[15px] font-bold">{d.valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
