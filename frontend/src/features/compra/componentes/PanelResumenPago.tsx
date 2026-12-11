import { Boton } from '@/components/Boton'
import { formatearFechaCorta, formatearHora } from '@/lib/fechas'
import { formatearPrecio, formatearSilla } from '@/lib/formato'
import type { Pasajero, ViajeResumen } from '@/types'
import { AyudaPagoFallido } from './AyudaPagoFallido'
import { ContadorReserva } from './ContadorReserva'

interface PanelResumenPagoProps {
  viaje: ViajeResumen
  pasajeros: Pasajero[]
  segundos: number | null
  idFormulario: string
  pagando: boolean
  deshabilitado: boolean
}

export function PanelResumenPago({ viaje, pasajeros, segundos, idFormulario, pagando, deshabilitado }: PanelResumenPagoProps) {
  const total = viaje.precio * pasajeros.length
  return (
    <aside className="rounded-tarjeta bg-oscuro p-6 text-white lg:sticky lg:top-[90px]" aria-label="Resumen del pago">
      <ContadorReserva segundos={segundos} etiqueta="Tus sillas siguen apartadas" />
      <p className="mt-5 text-[15px] text-[#d0d5dd]">
        {viaje.origen} → {viaje.destino} · {formatearFechaCorta(viaje.salida)} · {formatearHora(viaje.salida)}
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {pasajeros.map((p) => (
          <li key={p.silla} className="flex justify-between gap-3 rounded-campo bg-oscuro-2 px-3 py-2.5 text-[15px]">
            <span className="min-w-0 truncate">
              <b>Silla {formatearSilla(p.silla)}</b> · {p.nombre}
            </span>
            <span className="shrink-0">{formatearPrecio(viaje.precio)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex items-end justify-between border-t border-white/10 pt-5">
        <span className="text-[15px] text-[#d0d5dd]">Total a pagar</span>
        <span className="text-[32px] leading-none font-extrabold tabular-nums">{formatearPrecio(total)}</span>
      </div>
      <Boton
        type="submit"
        form={idFormulario}
        variante="acento"
        tamano="lg"
        anchoCompleto
        className="mt-5 tabular-nums"
        cargando={pagando}
        disabled={deshabilitado}
      >
        Pagar {formatearPrecio(total)}
      </Boton>
      <AyudaPagoFallido />
    </aside>
  )
}
