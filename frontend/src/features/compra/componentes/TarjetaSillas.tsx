import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Icono } from '@/components/Icono'
import { Spinner } from '@/components/Spinner'
import type { DetallePagoPendiente } from '@/types'
import type { AvisoSillas } from '../hooks/useReserva'
import { useMapaSillas } from '../hooks/useViaje'
import { LeyendaSillas } from './LeyendaSillas'
import { MapaBus } from './MapaBus'

interface TarjetaSillasProps {
  viajeId: string
  mias: number[]
  aviso: AvisoSillas | null
  pagoPendiente?: DetallePagoPendiente | null
  cancelandoPago?: boolean
  errorCancelacion?: string | null
  onRetomarPago?: () => void
  onCancelarPago?: () => void
  procesando: number[] | null
  bloqueado: boolean
  onAlternar: (silla: number) => void
}

/** "1. Sillas": mapa del bus, avisos (silla ocupada, máximo 5, pago pendiente) y leyenda. */
export function TarjetaSillas({
  viajeId,
  mias,
  aviso,
  pagoPendiente = null,
  cancelandoPago = false,
  errorCancelacion = null,
  onRetomarPago,
  onCancelarPago,
  procesando,
  bloqueado,
  onAlternar,
}: TarjetaSillasProps) {
  const mapa = useMapaSillas(viajeId)
  const ocupadasPorOtros = (mapa.data?.ocupadas ?? []).filter((s) => !mias.includes(s))

  return (
    <section
      className="min-w-0 rounded-tarjeta border border-borde bg-white p-5"
      aria-labelledby="titulo-sillas"
    >
      <h2 id="titulo-sillas" className="text-[22px] font-bold">
        1. Sillas
      </h2>
      <p className="mt-1 text-sm text-gris">Elige hasta 5. Cada silla crea un pasajero.</p>

      {pagoPendiente ? (
        <div
          role="status"
          className="mt-4 box-border w-full max-w-full overflow-hidden rounded-campo border border-[#fdba8c] bg-naranja-claro p-4 text-[#b93815]"
        >
          <div className="flex items-start gap-3">
            <Icono nombre="alerta" className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1 [overflow-wrap:break-word] text-sm leading-relaxed">
              <p className="font-bold [overflow-wrap:break-word]">
                {aviso?.mensaje ??
                  'Tienes un pago en proceso para esta reserva. Espera la confirmación antes de cambiar tus sillas.'}
              </p>
              {errorCancelacion && (
                <p className="mt-1 font-semibold text-rojo [overflow-wrap:break-word]">{errorCancelacion}</p>
              )}
            </div>
          </div>

          <div className="mt-3 flex w-full flex-col gap-2">
            {onRetomarPago && (
              <Boton
                tamano="sm"
                anchoCompleto
                multilinea
                onClick={onRetomarPago}
                disabled={cancelandoPago}
              >
                Retomar pago
              </Boton>
            )}
            {onCancelarPago && (
              <Boton
                variante="secundario"
                tamano="sm"
                anchoCompleto
                multilinea
                cargando={cancelandoPago}
                onClick={onCancelarPago}
              >
                Cancelar intento y cambiar sillas
              </Boton>
            )}
          </div>
        </div>
      ) : (
        aviso && (
          <Aviso tono="advertencia" titulo={aviso.mensaje} className="mt-4">
            {aviso.sillas.length > 0 && 'Actualizamos el mapa. Elige otra silla libre.'}
          </Aviso>
        )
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
