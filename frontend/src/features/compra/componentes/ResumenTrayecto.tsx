import { Icono } from '@/components/Icono'
import { formatearFechaCorta, formatearHora } from '@/lib/fechas'
import type { ViajeResumen } from '@/types'

/** Tarjeta superior: salida → llegada con el bus en el medio, y la fecha. */
export function ResumenTrayecto({ viaje }: { viaje: ViajeResumen }) {
  return (
    <section className="flex items-center gap-5 rounded-tarjeta border border-borde bg-white px-7 py-5" aria-label="Viaje">
      <div className="shrink-0">
        <p className="text-xs font-bold tracking-wider text-gris">SALIDA</p>
        <p className="text-2xl font-bold">{formatearHora(viaje.salida)}</p>
        <p className="text-sm text-gris">{viaje.origen}</p>
      </div>
      <div className="relative flex flex-1 items-center" aria-hidden="true">
        <span className="size-4 rounded-full border-[3px] border-azul bg-white" />
        <span className="h-[3px] flex-1 bg-azul" />
        <span className="size-4 rounded-full border-[3px] border-naranja bg-white" />
        <span className="absolute inset-x-0 flex justify-center">
          <span className="flex items-center gap-1.5 rounded-full bg-azul-claro px-3 py-1 text-xs font-bold text-azul">
            <Icono nombre="bus" tamano={14} />
            Bus N.º {viaje.busNumero}
          </span>
        </span>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-xs font-bold tracking-wider text-gris">LLEGADA</p>
        <p className="text-2xl font-bold">{formatearHora(viaje.llegada)}</p>
        <p className="text-sm text-gris">{viaje.destino}</p>
      </div>
      <div className="shrink-0 border-l border-borde pl-5">
        <p className="text-xs font-bold tracking-wider text-gris">FECHA</p>
        <p className="text-lg font-bold">{formatearFechaCorta(viaje.salida)}</p>
      </div>
    </section>
  )
}
