import { Boton } from '@/components/Boton'
import { Icono } from '@/components/Icono'
import { formatearPrecio } from '@/lib/formato'
import type { Compra } from '@/types'

interface PanelCompraProps {
  compra: Compra
  /** La compra está activa y el bus aún no sale. */
  cancelable: boolean
  onDescargar: () => void
  onCancelar: () => void
}

/** Columna derecha del detalle: lo pagado y las acciones. */
export function PanelCompra({ compra, cancelable, onDescargar, onCancelar }: PanelCompraProps) {
  const cancelada = compra.estado === 'cancelada'
  return (
    <aside className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-white p-6">
      <dl className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[15px]">
          <dt className="text-gris">Pagado ({compra.metodoPago === 'pse' ? 'PSE' : 'tarjeta'})</dt>
          <dd className="font-bold text-oscuro">{formatearPrecio(compra.total)}</dd>
        </div>
        {cancelada && (
          <div className="flex justify-between text-[15px]">
            <dt className="text-gris">Reembolso ({compra.reembolso?.porcentaje ?? 0} %)</dt>
            <dd className="font-bold text-verde">{formatearPrecio(compra.reembolso?.valor ?? 0)}</dd>
          </div>
        )}
      </dl>
      {!cancelada && (
        <Boton variante="secundario" anchoCompleto className="mt-2" onClick={onDescargar}>
          <Icono nombre="descargar" tamano={18} />
          Descargar tiquetes
        </Boton>
      )}
      {cancelable && (
        <Boton variante="peligroBorde" anchoCompleto onClick={onCancelar}>
          Cancelar tiquete
        </Boton>
      )}
    </aside>
  )
}
