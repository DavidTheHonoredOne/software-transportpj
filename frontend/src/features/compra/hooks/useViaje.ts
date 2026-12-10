import { useQuery } from '@tanstack/react-query'
import { viajesApi } from '@/api/viajes'

export const claveMapa = (viajeId: string) => ['viajes', viajeId, 'sillas'] as const

export const useViaje = (viajeId: string) =>
  useQuery({ queryKey: ['viajes', viajeId], queryFn: () => viajesApi.obtener(viajeId) })

export const useMapaSillas = (viajeId: string) =>
  useQuery({
    queryKey: claveMapa(viajeId),
    queryFn: () => viajesApi.sillas(viajeId),
    // Otros viajeros reservan al mismo tiempo: refrescar el mapa cada 20 s.
    refetchInterval: 20_000,
  })
