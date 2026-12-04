import { useParams } from 'react-router'
import { leerErrorApi } from '@/api/client'
import { BotonEnlace } from '@/components/BotonEnlace'
import { CargandoPagina } from '@/components/CargandoPagina'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { CompraSillas } from '../componentes/CompraSillas'
import { useViaje } from '../hooks/useViaje'

export function SillasPasajeros() {
  const { viajeId = '' } = useParams()
  const viaje = useViaje(viajeId)

  if (viaje.isPending) return <CargandoPagina texto="Cargando el viaje…" />
  if (viaje.isError) {
    return (
      <div className="px-6 py-24">
        <TarjetaEstado titulo="No encontramos este viaje" acciones={<BotonEnlace to="/">Buscar viajes</BotonEnlace>}>
          {leerErrorApi(viaje.error).mensaje}
        </TarjetaEstado>
      </div>
    )
  }
  return <CompraSillas viaje={viaje.data} />
}
