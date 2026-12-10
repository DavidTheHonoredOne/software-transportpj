import { Contenedor } from '@/components/Contenedor'
import { hoyIso } from '@/lib/fechas'
import { BannerRegistro } from '../componentes/BannerRegistro'
import { Buscador } from '../componentes/Buscador'
import { HeroInicio } from '../componentes/HeroInicio'
import { PasosViaje } from '../componentes/PasosViaje'
import { PieInicio } from '../componentes/PieInicio'
import { PreguntasFrecuentes } from '../componentes/PreguntasFrecuentes'
import { RutasFrecuentes } from '../componentes/RutasFrecuentes'
import { ViajaTranquilo } from '../componentes/ViajaTranquilo'
import { useBusquedaUrl } from '../hooks/useBusquedaUrl'

export function Inicio() {
  // "Cambiar búsqueda" vuelve aquí con la búsqueda anterior en la URL.
  const anterior = useBusquedaUrl()
  const base = anterior ?? { origen: 'Pamplona', destino: 'Cúcuta', fecha: hoyIso() }
  const inicial = { ...base, fecha: base.fecha < hoyIso() ? hoyIso() : base.fecha }

  return (
    <>
      <HeroInicio />
      <Contenedor className="relative -mt-[132px] pb-20">
        <Buscador inicial={inicial} />
        {/* Aparición escalonada (solo opacidad) de las secciones; el buscador queda fuera. */}
        <div className="escalonado">
          <div className="mt-12">
            <RutasFrecuentes />
          </div>
          <div className="mt-16">
            <PasosViaje />
          </div>
          <div className="mt-16">
            <ViajaTranquilo />
          </div>
          <div className="mt-20">
            <PreguntasFrecuentes />
          </div>
          <div className="mt-20">
            <BannerRegistro />
          </div>
        </div>
      </Contenedor>
      <PieInicio />
    </>
  )
}
