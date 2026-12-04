import { Boton } from '@/components/Boton'
import { TarjetaEstado } from '@/components/TarjetaEstado'

/** Hay viajes ese día, pero los filtros los ocultan todos. */
export function SinCoincidencias({ onQuitarFiltros }: { onQuitarFiltros: () => void }) {
  return (
    <div className="rounded-tarjeta border border-borde bg-white px-6 py-12">
      <TarjetaEstado
        titulo="Ningún viaje coincide con los filtros"
        acciones={
          <Boton variante="secundario" onClick={onQuitarFiltros}>
            Quitar filtros
          </Boton>
        }
      >
        Marca más horarios o muestra también los viajes agotados.
      </TarjetaEstado>
    </div>
  )
}
