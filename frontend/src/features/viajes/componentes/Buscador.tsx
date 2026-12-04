import type { DatosBusqueda } from '../esquemas'
import { useCiudades } from '../hooks/useConsultas'
import { FormularioBusqueda } from './FormularioBusqueda'

/** Tarjeta blanca de búsqueda. Espera las ciudades para que los selectores arranquen con la opción correcta. */
export function Buscador({ inicial }: { inicial: DatosBusqueda }) {
  const ciudades = useCiudades()

  return (
    <div className="rounded-tarjeta bg-white p-6 shadow-flotante">
      {ciudades.isPending && <div className="h-[82px] animate-pulse rounded-campo bg-fondo" aria-label="Cargando ciudades" />}
      {ciudades.isError && (
        <p role="alert" className="py-6 text-center text-sm text-rojo">
          No pudimos cargar las ciudades. Recarga la página.
        </p>
      )}
      {ciudades.isSuccess && <FormularioBusqueda inicial={inicial} ciudades={ciudades.data} />}
    </div>
  )
}
