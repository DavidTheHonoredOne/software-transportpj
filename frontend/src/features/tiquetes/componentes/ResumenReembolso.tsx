import { formatearPrecio } from '@/lib/formato'
import type { CotizacionReembolso } from '@/types'

/** Lo pagado y lo que se devuelve, en grande, antes de confirmar. */
export function ResumenReembolso({ cotizacion }: { cotizacion: CotizacionReembolso }) {
  const { pagado, porcentaje, valor } = cotizacion
  return (
    <dl className="rounded-campo bg-fondo px-4 py-3.5">
      <div className="flex justify-between text-sm text-gris">
        <dt>Pagaste</dt>
        <dd>{formatearPrecio(pagado)}</dd>
      </div>
      <div className="mt-1.5 flex items-center justify-between">
        <dt className="text-sm text-gris">Reembolso ({porcentaje} %)</dt>
        <dd className={`text-[22px] font-extrabold ${valor > 0 ? 'text-verde' : 'text-rojo'}`}>
          {valor > 0 ? formatearPrecio(valor) : 'Sin reembolso'}
        </dd>
      </div>
    </dl>
  )
}
