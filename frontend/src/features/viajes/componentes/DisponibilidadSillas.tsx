import { Insignia } from '@/components/Insignia'

/** "28 sillas libres", "¡Quedan 4!" o "Sin sillas". */
export function DisponibilidadSillas({ libres }: { libres: number }) {
  if (libres === 0) return <Insignia tono="gris">Sin sillas</Insignia>
  if (libres <= 5) return <Insignia tono="naranja">¡Quedan {libres}!</Insignia>
  return <Insignia tono="verde">{libres} sillas libres</Insignia>
}
