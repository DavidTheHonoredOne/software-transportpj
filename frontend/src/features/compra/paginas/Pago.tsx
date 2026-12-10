import { Navigate, useParams } from 'react-router'
import { leerErrorApi } from '@/api/client'
import { Boton } from '@/components/Boton'
import { CargandoPagina } from '@/components/CargandoPagina'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { useCompraStore } from '@/store/compraStore'
import { CompraPago } from '../componentes/CompraPago'
import { useViaje } from '../hooks/useViaje'

/** Sin reserva activa de este viaje o sin pasajeros no hay nada que pagar: volver a elegir sillas. */
export function Pago() {
  const { viajeId = '' } = useParams()
  const reserva = useCompraStore((s) => s.reserva)
  const pasajeros = useCompraStore((s) => s.pasajeros)
  const viaje = useViaje(viajeId)

  const listo = reserva?.viajeId === viajeId && pasajeros.length === reserva.sillas.length && pasajeros.length > 0
  if (!listo) return <Navigate to={`/compra/${viajeId}`} replace />
  if (viaje.isPending) return <CargandoPagina />
  if (viaje.isError) {
    return (
      <div className="px-6 py-24">
        <TarjetaEstado
          titulo="No pudimos cargar el viaje"
          acciones={<Boton onClick={() => void viaje.refetch()}>Intentar de nuevo</Boton>}
        >
          {leerErrorApi(viaje.error).mensaje}
        </TarjetaEstado>
      </div>
    )
  }
  return <CompraPago viaje={viaje.data} reserva={reserva} pasajeros={pasajeros} />
}
