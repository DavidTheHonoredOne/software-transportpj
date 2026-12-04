import { api } from './client'
import type {
  Bus,
  BusDatos,
  Conductor,
  ConductorDatos,
  ProgramarViajeDatos,
  Ruta,
  RutaDatos,
  ViajeAdmin,
} from '@/types'

export const adminApi = {
  listarRutas: () => api.get<Ruta[]>('/admin/rutas').then((r) => r.data),

  crearRuta: (datos: RutaDatos) => api.post<Ruta>('/admin/rutas', datos).then((r) => r.data),

  actualizarRuta: (id: string, datos: RutaDatos) => api.put<Ruta>(`/admin/rutas/${id}`, datos).then((r) => r.data),

  listarBuses: () => api.get<Bus[]>('/admin/buses').then((r) => r.data),

  crearBus: (datos: BusDatos) => api.post<Bus>('/admin/buses', datos).then((r) => r.data),

  listarConductores: () => api.get<Conductor[]>('/admin/conductores').then((r) => r.data),

  crearConductor: (datos: ConductorDatos) =>
    api.post<Conductor>('/admin/conductores', datos).then((r) => r.data),

  listarViajes: (fecha: string) =>
    api.get<ViajeAdmin[]>('/admin/viajes', { params: { fecha } }).then((r) => r.data),

  programarViaje: (datos: ProgramarViajeDatos) =>
    api.post<ViajeAdmin>('/admin/viajes', datos).then((r) => r.data),
}
