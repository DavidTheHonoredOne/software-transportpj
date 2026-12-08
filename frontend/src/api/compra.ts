import { api } from './client'
import type {
  CancelarPagoPendienteRespuesta,
  Compra,
  Pago,
  PagoPendienteResumen,
  PagoSolicitud,
  Reserva,
} from '@/types'

export {
  CLAVE_PAGO_PSE_PENDIENTE,
  extraerDetallePagoPendiente,
  formatearCodigoCompra,
  guardarContextoPagoPendiente,
  leerContextoPagoPendiente,
  limpiarContextoPagoPendiente,
  tienePagoPendienteParaReserva,
  urlRetomarPago,
  type ContextoPagoPsePendiente,
} from '@/lib/pagoPendienteStorage'

export const compraApi = {
  reservar: (viajeId: string, sillas: number[]) =>
    api.post<Reserva>('/reservas', { viajeId, sillas }).then((r) => r.data),

  cambiarSillas: (reservaId: string, sillas: number[]) =>
    api.put<Reserva>(`/reservas/${reservaId}`, { sillas }).then((r) => r.data),

  obtenerReserva: (reservaId: string) => api.get<Reserva>(`/reservas/${reservaId}`).then((r) => r.data),

  liberar: (reservaId: string) => api.delete(`/reservas/${reservaId}`).then(() => undefined),

  pagar: (solicitud: PagoSolicitud) => api.post<Pago>('/pagos', solicitud).then((r) => r.data),

  obtenerPago: (pagoId: string) => api.get<Pago>(`/pagos/${pagoId}`).then((r) => r.data),

  listarPagosPendientes: () =>
    api.get<PagoPendienteResumen[]>('/pagos/pendientes').then((r) => r.data),

  cancelarPagoPendiente: (idPago: string) =>
    api
      .post<CancelarPagoPendienteRespuesta>(`/pagos/${encodeURIComponent(idPago)}/cancelar-pendiente`)
      .then((r) => r.data),

  obtenerCompra: (compraId: string) => api.get<Compra>(`/compras/${compraId}`).then((r) => r.data),
}
