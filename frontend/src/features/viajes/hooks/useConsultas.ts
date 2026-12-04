import { useQuery } from '@tanstack/react-query'
import { viajesApi } from '@/api/viajes'
import type { BusquedaViajes } from '@/types'

export const clavesViajes = {
  ciudades: ['ciudades'] as const,
  rutas: ['rutas'] as const,
  busqueda: (b: BusquedaViajes) => ['viajes', b] as const,
  disponibilidad: (origen: string, destino: string, desde: string, dias: number) =>
    ['viajes', 'disponibilidad', origen, destino, desde, dias] as const,
}

export const useCiudades = () =>
  useQuery({ queryKey: clavesViajes.ciudades, queryFn: viajesApi.ciudades, staleTime: 5 * 60_000 })

export const useRutas = () =>
  useQuery({ queryKey: clavesViajes.rutas, queryFn: viajesApi.rutas, staleTime: 5 * 60_000 })

export const useViajes = (busqueda: BusquedaViajes | null) =>
  useQuery({
    queryKey: clavesViajes.busqueda(busqueda ?? { origen: '', destino: '', fecha: '' }),
    queryFn: () => viajesApi.buscar(busqueda!),
    enabled: busqueda !== null,
  })

export const useDisponibilidad = (
  busqueda: BusquedaViajes | null,
  desde: string,
  dias: number,
  habilitado = true,
) =>
  useQuery({
    queryKey: clavesViajes.disponibilidad(busqueda?.origen ?? '', busqueda?.destino ?? '', desde, dias),
    queryFn: () => viajesApi.disponibilidad(busqueda!.origen, busqueda!.destino, desde, dias),
    enabled: busqueda !== null && habilitado,
  })
