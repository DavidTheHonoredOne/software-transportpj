import { Aviso } from '@/components/Aviso'
import { Spinner } from '@/components/Spinner'
import type { AvisoSillas } from '../hooks/useReserva'
import { useMapaSillas } from '../hooks/useViaje'
import { LeyendaSillas } from './LeyendaSillas'
import { MapaBus } from './MapaBus'

interface TarjetaSillasProps {
  viajeId: string
  mias: number[]
  aviso: AvisoSillas | null
  procesando: number[] | null
  bloqueado: boolean
  onAlternar: (silla: number) => void
}

/** "1. Sillas": mapa del bus, avisos (silla ocupada, máximo 5) y leyenda. */
export function TarjetaSillas({ viajeId, mias, aviso, procesando, bloqueado, onAlternar }: TarjetaSillasProps) {
  const mapa = useMapaSillas(viajeId)
  const ocupadasPorOtros = (mapa.data?.ocupadas ?? []).filter((s) => !mias.includes(s))

  return (
    <section className="rounded-tarjeta border border-borde bg-white p-5" aria-labelledby="titulo-sillas">
      <h2 id="titulo-sillas" className="text-[22px] font-bold">
        1. Sillas
      </h2>
      <p className="mt-1 text-sm text-gris">Elige hasta 5. Cada silla crea un pasajero.</p>

      {aviso && (
        <Aviso tono="advertencia" titulo={aviso.mensaje} className="mt-4">
          {aviso.sillas.length > 0 && 'Actualizamos el mapa. Elige otra silla libre.'}
        </Aviso>
      )}

      <div className="mt-4">
        {mapa.isPending && (
          <div className="flex h-[480px] items-center justify-center rounded-[28px] bg-[#f2f4f7] text-azul">
            <Spinner />
          </div>
        )}
        {mapa.isError && <Aviso>No pudimos cargar el mapa de sillas. Recarga la página.</Aviso>}
        {mapa.isSuccess && (
          <MapaBus
            capacidad={mapa.data.capacidad}
            ocupadas={ocupadasPorOtros}
            mias={mias}
            perdidas={aviso?.sillas ?? []}
            procesando={procesando}
            deshabilitado={bloqueado}
            onAlternar={onAlternar}
          />
        )}
      </div>
      <LeyendaSillas />
    </section>
  )
}
