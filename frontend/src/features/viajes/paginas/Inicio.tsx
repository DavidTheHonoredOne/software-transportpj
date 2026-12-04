import { Contenedor } from '@/components/Contenedor'
import { hoyIso } from '@/lib/fechas'
import { Beneficios } from '../componentes/Beneficios'
import { Buscador } from '../componentes/Buscador'
import { HeroInicio } from '../componentes/HeroInicio'
import { RutasFrecuentes } from '../componentes/RutasFrecuentes'
import { useBusquedaUrl } from '../hooks/useBusquedaUrl'

export function Inicio() {
  // "Cambiar búsqueda" vuelve aquí con la búsqueda anterior en la URL.
  const anterior = useBusquedaUrl()
  const base = anterior ?? { origen: 'Pamplona', destino: 'Cúcuta', fecha: hoyIso() }
  const inicial = { ...base, fecha: base.fecha < hoyIso() ? hoyIso() : base.fecha }

  return (
    <>
      <HeroInicio />
      <Contenedor className="relative -mt-[75px] pb-16">
        <Buscador inicial={inicial} />
        <div className="mt-12">
          <RutasFrecuentes />
        </div>
        <div className="mt-9">
          <Beneficios />
        </div>
      </Contenedor>
    </>
  )
}
