import { Boton } from '@/components/Boton'
import { formatearPrecio } from '@/lib/formato'
import { ContadorReserva } from './ContadorReserva'

interface PanelResumenSillasProps {
  segundos: number | null
  sillas: number[]
  precio: number
  onIrAPagar: () => void
  deshabilitado: boolean
}

/** Panel oscuro de la derecha: contador, tiquetes, sillas, total e "Ir a pagar". */
export function PanelResumenSillas({ segundos, sillas, precio, onIrAPagar, deshabilitado }: PanelResumenSillasProps) {
  return (
    <aside className="rounded-tarjeta bg-oscuro p-6 text-white lg:sticky lg:top-[90px]" aria-label="Resumen de la compra">
      <ContadorReserva segundos={segundos} />
      <dl className="mt-5 flex flex-col gap-2 text-[15px]">
        <div className="flex justify-between">
          <dt className="text-[#d0d5dd]">Tiquetes</dt>
          <dd>
            {sillas.length} × {formatearPrecio(precio)}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[#d0d5dd]">Sillas</dt>
          <dd>{sillas.length ? sillas.join(', ') : '—'}</dd>
        </div>
      </dl>
      <div className="mt-5 flex items-end justify-between border-t border-white/10 pt-5">
        <span className="text-[15px] text-[#d0d5dd]">Total</span>
        <span className="text-[32px] leading-none font-extrabold tabular-nums">{formatearPrecio(sillas.length * precio)}</span>
      </div>
      <Boton variante="acento" tamano="lg" anchoCompleto className="mt-5" onClick={onIrAPagar} disabled={deshabilitado}>
        Ir a pagar
      </Boton>
      <p className="mt-3 text-[13px] text-[#d0d5dd]">Pagas con tarjeta o PSE en el siguiente paso.</p>
    </aside>
  )
}
