import { BotonEnlace } from '@/components/BotonEnlace'
import { Contenedor } from '@/components/Contenedor'
import type { BusquedaViajes } from '@/types'
import { FranjaDias } from './FranjaDias'

interface EncabezadoResultadosProps {
  busqueda: BusquedaViajes
  onCambiarFecha: (fecha: string) => void
}

export function EncabezadoResultados({ busqueda, onCambiarFecha }: EncabezadoResultadosProps) {
  const volver = `/?${new URLSearchParams({ ...busqueda }).toString()}`
  return (
    <section className="border-b border-borde bg-white">
      <Contenedor className="py-5">
        <div className="flex items-center justify-between gap-4">
          <h1 className="flex flex-wrap items-center gap-3 text-[26px] font-bold text-oscuro">
            {busqueda.origen}
            <svg width="46" height="14" viewBox="0 0 46 14" aria-label="a">
              <circle cx="6" cy="7" r="4.5" fill="#fff" stroke="#1D4ED8" strokeWidth="2.5" />
              <path d="M11 7h24" stroke="#1D4ED8" strokeWidth="2.5" />
              <circle cx="40" cy="7" r="4.5" fill="#fff" stroke="#F97316" strokeWidth="2.5" />
            </svg>
            {busqueda.destino}
          </h1>
          <BotonEnlace to={volver} variante="secundario" tamano="sm" className="h-11 shrink-0">
            Cambiar búsqueda
          </BotonEnlace>
        </div>
        <div className="mt-4">
          <FranjaDias fecha={busqueda.fecha} onElegir={onCambiarFecha} />
        </div>
      </Contenedor>
    </section>
  )
}
