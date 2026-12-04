import { api } from './client'
import type { Compra, CotizacionReembolso, FiltroCompras } from '@/types'

export const tiquetesApi = {
  listar: (filtro: FiltroCompras) => api.get<Compra[]>('/compras', { params: { filtro } }).then((r) => r.data),

  obtener: (compraId: string) => api.get<Compra>(`/compras/${compraId}`).then((r) => r.data),

  cotizarReembolso: (compraId: string) =>
    api.get<CotizacionReembolso>(`/compras/${compraId}/reembolso`).then((r) => r.data),

  cancelar: (compraId: string) => api.post<Compra>(`/compras/${compraId}/cancelar`).then((r) => r.data),
}
