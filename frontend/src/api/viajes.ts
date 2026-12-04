import { api } from './client'
import type { BusquedaViajes, DisponibilidadDia, MapaSillas, Ruta, ViajeResumen } from '@/types'

export const viajesApi = {
  ciudades: () => api.get<string[]>('/ciudades').then((r) => r.data),

  rutas: () => api.get<Ruta[]>('/rutas').then((r) => r.data),

  buscar: (busqueda: BusquedaViajes) =>
    api.get<ViajeResumen[]>('/viajes', { params: busqueda }).then((r) => r.data),

  disponibilidad: (origen: string, destino: string, desde: string, dias = 7) =>
    api
      .get<DisponibilidadDia[]>('/viajes/disponibilidad', { params: { origen, destino, desde, dias } })
      .then((r) => r.data),

  obtener: (id: string) => api.get<ViajeResumen>(`/viajes/${id}`).then((r) => r.data),

  sillas: (id: string) => api.get<MapaSillas>(`/viajes/${id}/sillas`).then((r) => r.data),
}
