import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { compraApi } from '@/api/compra'
import { tiquetesApi } from '@/api/tiquetes'
import { useSesionStore } from '@/store/sesionStore'
import type { FiltroCompras } from '@/types'

/** Claves compartidas con la confirmación de compra (['compras', id]). */
export const clavesCompras = {
  todas: ['compras'] as const,
  lista: (filtro: FiltroCompras) => ['compras', 'lista', filtro] as const,
  detalle: (id: string) => ['compras', id] as const,
  reembolso: (id: string) => ['compras', id, 'reembolso'] as const,
}

export const clavePagosPendientes = ['pagos', 'pendientes'] as const
export const clavePagosPendientesUsuario = (usuarioId: string | null) =>
  ['pagos', 'pendientes', usuarioId] as const

export const useCompras = (filtro: FiltroCompras, habilitado = true) =>
  useQuery({
    queryKey: clavesCompras.lista(filtro),
    queryFn: () => tiquetesApi.listar(filtro),
    enabled: habilitado,
  })

export const usePagosPendientes = () => {
  const usuarioId = useSesionStore((s) => s.usuario?.id ?? null)
  return useQuery({
    queryKey: clavePagosPendientesUsuario(usuarioId),
    queryFn: () => compraApi.listarPagosPendientes(),
    enabled: usuarioId !== null,
    staleTime: 0,
    retry: false,
  })
}

export const useCompra = (id: string) =>
  useQuery({ queryKey: clavesCompras.detalle(id), queryFn: () => tiquetesApi.obtener(id) })

/** Cotización del reembolso; se pide de nuevo cada vez que se abre el modal (staleTime 0). */
export const useCotizacionReembolso = (id: string, activa: boolean) =>
  useQuery({
    queryKey: clavesCompras.reembolso(id),
    queryFn: () => tiquetesApi.cotizarReembolso(id),
    enabled: activa,
    staleTime: 0,
    gcTime: 0,
  })

export function useCancelarCompra(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => tiquetesApi.cancelar(id),
    onSuccess: (compra) => {
      queryClient.setQueryData(clavesCompras.detalle(id), compra)
      // Listas, disponibilidad y mapas de sillas cambian: las sillas quedaron libres.
      void queryClient.invalidateQueries({ queryKey: clavesCompras.todas })
      void queryClient.invalidateQueries({ queryKey: ['viajes'] })
    },
  })
}
