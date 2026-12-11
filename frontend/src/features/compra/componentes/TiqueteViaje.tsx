import { formatearFechaCorta, formatearHora } from '@/lib/fechas'
import { enmascararDocumento, formatearSilla } from '@/lib/formato'
import type { Tiquete, ViajeResumen } from '@/types'
import { CodigoQr } from './CodigoQr'

interface TiqueteViajeProps {
  tiquete: Tiquete
  viaje: ViajeResumen
  numero: number
  total: number
}

/** Tiquete tipo pasabordo: cuerpo, perforación lateral y talón oscuro con QR, uno por pasajero. */
export function TiqueteViaje({ tiquete, viaje, numero, total }: TiqueteViajeProps) {
  const datos = [
    { etiqueta: 'Pasajero', valor: tiquete.pasajero.nombre },
    { etiqueta: 'Documento', valor: enmascararDocumento(tiquete.pasajero.documento, 'Doc.') },
    { etiqueta: 'Fecha', valor: formatearFechaCorta(viaje.salida) },
  ]
  return (
    <article
      className="flex overflow-hidden rounded-tarjeta border border-borde bg-white break-inside-avoid"
      aria-label={`Tiquete ${numero} de ${total}, silla ${tiquete.silla}`}
    >
      <div className="min-w-0 flex-1 p-7">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-azul-claro px-2.5 py-1 text-xs font-bold text-azul">
            TIQUETE {numero} DE {total}
          </span>
          <span className="text-sm text-gris">Bus N.º {viaje.busNumero}</span>
        </div>
        <div className="mt-4 flex items-center gap-4">
          <div>
            <p className="text-[28px] leading-tight font-bold">{formatearHora(viaje.salida)}</p>
            <p className="text-[15px] text-gris">{viaje.origen}</p>
          </div>
          <div className="flex flex-1 items-center self-start pt-4" aria-hidden="true">
            <span className="size-3.5 rounded-full border-2 border-azul bg-white" />
            <span className="h-[3px] flex-1 bg-azul" />
            <span className="size-3.5 rounded-full border-2 border-naranja bg-white" />
          </div>
          <div className="text-right">
            <p className="text-[28px] leading-tight font-bold">{formatearHora(viaje.llegada)}</p>
            <p className="text-[15px] text-gris">{viaje.destino}</p>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {datos.map((d) => (
            <div key={d.etiqueta} className="min-w-0">
              <dt className="text-sm text-gris">{d.etiqueta}</dt>
              <dd className="truncate text-[15px] font-bold">{d.valor}</dd>
            </div>
          ))}
          <div>
            <dt className="text-sm text-gris">Silla</dt>
            <dd className="text-[22px] leading-tight font-extrabold text-azul">{formatearSilla(tiquete.silla)}</dd>
          </div>
        </dl>
      </div>
      <div className="relative flex w-[250px] shrink-0 flex-col items-center justify-center gap-3 bg-oscuro p-5 max-sm:hidden print:bg-white">
        {/* Perforación de pasabordo: muescas arriba y abajo unidas por una línea de agujeros. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-0 print:hidden">
          <span className="absolute -top-px left-0 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-borde bg-fondo" />
          <span className="absolute inset-y-4 left-0 border-l-[3px] border-dotted border-white/60" />
          <span className="absolute -bottom-px left-0 size-5 -translate-x-1/2 translate-y-1/2 rounded-full border border-borde bg-fondo" />
        </span>
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 hidden border-l-2 border-dashed border-borde print:block"
        />
        <CodigoQr texto={tiquete.codigo} />
        <p className="text-sm text-[#d0d5dd] print:text-oscuro">Muéstralo al abordar</p>
      </div>
    </article>
  )
}
