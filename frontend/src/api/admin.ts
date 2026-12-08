import { api } from './client'
import type {
  Bus,
  BusDatos,
  Conductor,
  ConductorDatos,
  EstadoBusManual,
  EstadoConductorManual,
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

  // ── Propuesta Admin v2 (pendiente backend; ver docs/api.md) ──
  cancelarViaje: (id: string) => api.post<ViajeAdmin>(`/admin/viajes/${id}/cancelar`).then((r) => r.data),

  cambiarEstadoBus: (id: string, estado: EstadoBusManual) =>
    api.patch<Bus>(`/admin/buses/${id}/estado`, { estado }).then((r) => r.data),

  eliminarBus: (id: string) => api.delete(`/admin/buses/${id}`).then(() => undefined),

  actualizarConductor: (id: string, datos: ConductorDatos) =>
    api.put<Conductor>(`/admin/conductores/${id}`, datos).then((r) => r.data),

  cambiarEstadoConductor: (id: string, estado: EstadoConductorManual) =>
    api.patch<Conductor>(`/admin/conductores/${id}/estado`, { estado }).then((r) => r.data),

  eliminarConductor: (id: string) => api.delete(`/admin/conductores/${id}`).then(() => undefined),
}
