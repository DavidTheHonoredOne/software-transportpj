import { formatearFechaCorta, formatearHora } from '@/lib/fechas'
import { formatearSilla } from '@/lib/formato'
import type { Compra } from '@/types'
import { EstadoCompra } from './EstadoCompra'

/** Tarjeta principal del detalle: trayecto, horario y pasajeros. */
export function ResumenCompra({ compra, ahora }: { compra: Compra; ahora: number }) {
  const { viaje } = compra
  const datos = [
    { etiqueta: 'Fecha', valor: formatearFechaCorta(viaje.salida) },
    { etiqueta: 'Salida', valor: formatearHora(viaje.salida) },
    { etiqueta: 'Llegada', valor: formatearHora(viaje.llegada) },
    { etiqueta: 'Bus', valor: `N.º ${viaje.busNumero}` },
  ]

  return (
    <section className="rounded-tarjeta border border-borde bg-white p-7" aria-labelledby="titulo-compra">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="titulo-compra" className="text-[26px] leading-tight font-extrabold text-oscuro">
          {viaje.origen} → {viaje.destino}
        </h1>
        <EstadoCompra compra={compra} ahora={ahora} />
      </div>
      <p className="mt-1 text-sm text-gris">Compra N.º {compra.id}</p>

      <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {datos.map((d) => (
          <div key={d.etiqueta}>
            <dt className="text-[13px] text-gris">{d.etiqueta}</dt>
            <dd className="mt-0.5 text-[17px] font-bold text-oscuro">{d.valor}</dd>
          </div>
        ))}
      </dl>

      <h2 className="mt-7 text-sm font-bold text-etiqueta">Pasajeros</h2>
      <ul className="mt-2 divide-y divide-borde">
        {compra.tiquetes.map((t) => (
          <li key={t.id} className="py-2.5 text-[15px] text-oscuro">
            <b>Silla {formatearSilla(t.silla)}</b> <span className="text-gris">· {t.pasajero.nombre}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
