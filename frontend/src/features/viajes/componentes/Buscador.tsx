import { Icono } from '@/components/Icono'
import type { DatosBusqueda } from '../esquemas'
import { useCiudades } from '../hooks/useConsultas'
import { FormularioBusqueda } from './FormularioBusqueda'
import { IconoInicio } from './IconoInicio'

/** Tarjeta blanca de búsqueda. Espera las ciudades para que los selectores arranquen con la opción correcta. */
export function Buscador({ inicial }: { inicial: DatosBusqueda }) {
  const ciudades = useCiudades()

  return (
    <div id="buscador" className="scroll-mt-24 rounded-tarjeta bg-white p-6 shadow-flotante">
      {ciudades.isPending && <div className="h-[82px] animate-pulse motion-reduce:animate-none rounded-campo bg-fondo" aria-label="Cargando ciudades" />}
      {ciudades.isError && (
        <p role="alert" className="py-6 text-center text-sm text-rojo">
          No pudimos cargar las ciudades. Recarga la página.
        </p>
      )}
      {ciudades.isSuccess && <FormularioBusqueda inicial={inicial} ciudades={ciudades.data} />}

      <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-borde pt-4 text-[13px] text-gris">
        <li className="flex items-center gap-2">
          <Icono nombre="candado" tamano={15} className="text-verde" />
          Pago seguro con tarjeta o PSE
        </li>
        <li className="flex items-center gap-2">
          <IconoInicio nombre="qr" tamano={15} className="text-azul" />
          Tiquete digital con QR
        </li>
        <li className="flex items-center gap-2">
          <Icono nombre="reembolso" tamano={15} className="text-naranja" />
          Reembolso de hasta el 90 %
        </li>
      </ul>
    </div>
  )
}
