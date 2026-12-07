import { BarraReembolso } from './BarraReembolso'
import { Beneficios } from './Beneficios'

/** Tarjeta azul de cancelación + beneficios. */
export function ViajaTranquilo() {
  return (
    <section aria-labelledby="titulo-tranquilo" className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
      <div className="flex flex-col justify-between gap-8 rounded-tarjeta bg-azul p-7 text-white md:p-8">
        <div>
          <p className="text-xs font-bold tracking-[0.12em] text-[#d1e0ff] uppercase">Viaja tranquilo</p>
          <h2 id="titulo-tranquilo" className="mt-3 text-[28px] leading-tight font-extrabold tracking-tight">
            ¿Cambiaron tus planes? Cancela desde tu celular.
          </h2>
          <p className="mt-3 text-[15px] text-[#d1e0ff]">
            Entra a tus tiquetes, elige el viaje y antes de confirmar verás exactamente cuánto te devolvemos.
          </p>
        </div>
        <BarraReembolso />
      </div>
      <Beneficios />
    </section>
  )
}
