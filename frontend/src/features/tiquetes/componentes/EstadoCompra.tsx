import { Insignia } from '@/components/Insignia'
import { dayjs } from '@/lib/fechas'
import type { Compra } from '@/types'

/** Activo, Viajado o Cancelado, según el estado y la hora de salida. */
export function EstadoCompra({ compra, ahora }: { compra: Compra; ahora: number }) {
  if (compra.estado === 'cancelada') return <Insignia tono="rojo">Cancelado</Insignia>
  if (dayjs(compra.viaje.salida).unix() <= ahora) return <Insignia tono="gris">Viajado</Insignia>
  return <Insignia tono="verde">Activo</Insignia>
}
