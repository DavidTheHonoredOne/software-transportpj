import { BotonEnlace } from '@/components/BotonEnlace'
import { TarjetaEstado } from '@/components/TarjetaEstado'

export function NoEncontrado() {
  return (
    <div className="px-6 py-24">
      <TarjetaEstado
        titulo="No encontramos esta página"
        acciones={<BotonEnlace to="/">Volver a buscar viajes</BotonEnlace>}
      >
        Puede que el enlace esté mal escrito o que la página ya no exista.
      </TarjetaEstado>
    </div>
  )
}
