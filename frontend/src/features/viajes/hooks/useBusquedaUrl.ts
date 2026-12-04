import { useSearchParams } from 'react-router'
import { dayjs } from '@/lib/fechas'
import type { BusquedaViajes } from '@/types'

/** Lee origen/destino/fecha de la URL (?origen=&destino=&fecha=). `null` si faltan o no son válidos. */
export function useBusquedaUrl(): BusquedaViajes | null {
  const [params] = useSearchParams()
  const origen = params.get('origen')?.trim()
  const destino = params.get('destino')?.trim()
  const fecha = params.get('fecha') ?? ''
  if (!origen || !destino || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !dayjs(fecha).isValid()) return null
  return { origen, destino, fecha }
}

export const urlResultados = (b: BusquedaViajes) => `/viajes?${new URLSearchParams({ ...b }).toString()}`
