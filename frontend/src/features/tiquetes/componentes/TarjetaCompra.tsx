import { BotonEnlace } from '@/components/BotonEnlace'
import { dayjs, formatearFechaCorta, formatearHora } from '@/lib/fechas'
import { formatearPrecio, formatearSilla } from '@/lib/formato'
import { porcentajeReembolso } from '@/lib/reembolso'
import type { Compra } from '@/types'
import { EstadoCompra } from './EstadoCompra'
import { InsigniaFecha } from './InsigniaFecha'

interface TarjetaCompraProps {
  compra: Compra
  ahora: number
  destacada?: boolean
}

function notaCompra(compra: Compra, ahora: number): string {
  if (compra.estado === 'cancelada') {
    const r = compra.reembolso
    return r && r.valor > 0 ? `Reembolso: ${formatearPrecio(r.valor)} (${r.porcentaje} %)` : 'Sin reembolso'
  }
  const minutos = Math.floor((dayjs(compra.viaje.salida).unix() - ahora) / 60)
  if (minutos <= 0) return `Viajaste el ${formatearFechaCorta(compra.viaje.salida).toLowerCase()}`
  const porcentaje = porcentajeReembolso(minutos)
  return porcentaje > 0 ? `Si cancelas hoy: reembolso ${porcentaje} %` : 'Si cancelas ahora: sin reembolso'
}

/** Fila de "Mis tiquetes": fecha, trayecto, sillas, estado y enlace al detalle. */
export function TarjetaCompra({ compra, ahora, destacada = false }: TarjetaCompraProps) {
  const { viaje, tiquetes } = compra
  const sillas = tiquetes.map((t) => formatearSilla(t.silla)).join(', ')
  const pasajeros = `${tiquetes.length} ${tiquetes.length === 1 ? 'pasajero' : 'pasajeros'}`

  return (
    <article className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-tarjeta border border-borde bg-white px-5 py-4 sm:flex-nowrap">
      <InsigniaFecha iso={viaje.salida} destacada={destacada} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[17px] font-bold text-oscuro">
          {viaje.origen} → {viaje.destino}
        </h2>
        <p className="mt-0.5 text-sm text-gris">
          {formatearHora(viaje.salida)} · {tiquetes.length === 1 ? 'Silla' : 'Sillas'} {sillas} · {pasajeros}
        </p>
      </div>
      <div className="flex flex-col items-start gap-1 sm:w-[210px]">
        <EstadoCompra compra={compra} ahora={ahora} />
        <p className="text-[13px] text-gris">{notaCompra(compra, ahora)}</p>
      </div>
      <BotonEnlace to={`/mis-tiquetes/${compra.id}`} variante="secundario" tamano="sm" aria-label={`Ver detalle de la compra ${compra.id}`}>
        Ver detalle
      </BotonEnlace>
    </article>
  )
}
