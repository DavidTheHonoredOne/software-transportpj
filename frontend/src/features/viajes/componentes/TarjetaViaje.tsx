import { BotonEnlace } from '@/components/BotonEnlace'
import { Boton } from '@/components/Boton'
import { formatearDuracion, formatearHora } from '@/lib/fechas'
import { formatearPrecio } from '@/lib/formato'
import type { ViajeResumen } from '@/types'
import { DisponibilidadSillas } from './DisponibilidadSillas'
import { LineaTrayecto } from './LineaTrayecto'

/** Fila de resultados: horario, trayecto, sillas libres, precio y "Elegir sillas". */
export function TarjetaViaje({ viaje }: { viaje: ViajeResumen }) {
  const agotado = viaje.sillasLibres === 0
  const textoHora = agotado ? 'text-gris-claro' : 'text-oscuro'

  return (
    <article
      className={`flex flex-col gap-4 rounded-tarjeta border border-borde p-5 transition-shadow duration-200 hover:shadow-flotante sm:flex-row sm:items-center sm:px-6 ${
        agotado ? 'bg-[#fafbfc]' : 'bg-white'
      }`}
      aria-label={`Salida ${formatearHora(viaje.salida)}, ${agotado ? 'agotado' : `${viaje.sillasLibres} sillas libres`}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3 xl:gap-4">
        <div className="shrink-0">
          <p className={`text-xl font-bold whitespace-nowrap xl:text-2xl ${textoHora}`}>{formatearHora(viaje.salida)}</p>
          <p className="text-sm text-gris">{viaje.origen}</p>
        </div>
        <LineaTrayecto
          apagada={agotado}
          arriba={formatearDuracion(viaje.duracionMin)}
          abajo={`Bus N.º ${viaje.busNumero}`}
        />
        <div className="shrink-0 text-right">
          <p className={`text-xl font-bold whitespace-nowrap xl:text-2xl ${textoHora}`}>{formatearHora(viaje.llegada)}</p>
          <p className="text-sm text-gris">{viaje.destino}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 border-borde sm:border-l sm:pl-4 xl:gap-5 xl:pl-5">
        <div className="flex flex-col items-end gap-1">
          <DisponibilidadSillas libres={viaje.sillasLibres} />
          <p className={`text-xl font-bold whitespace-nowrap xl:text-2xl ${textoHora}`}>{formatearPrecio(viaje.precio)}</p>
        </div>
        {agotado ? (
          <Boton disabled className="w-[120px] xl:w-[128px] !bg-[#f2f4f7] !text-gris-claro">
            Agotado
          </Boton>
        ) : (
          <BotonEnlace to={`/compra/${viaje.id}`} className="w-[120px] xl:w-[128px]">
            Elegir sillas
          </BotonEnlace>
        )}
      </div>
    </article>
  )
}
