import { Navigate, useParams } from 'react-router'
import { CargandoPagina } from '@/components/CargandoPagina'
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
  if (viaje.isError) return <Navigate to="/" replace />
  return <CompraPago viaje={viaje.data} reserva={reserva} pasajeros={pasajeros} />
}
