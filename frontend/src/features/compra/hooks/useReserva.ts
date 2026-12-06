import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { compraApi } from '@/api/compra'
import { leerErrorApi } from '@/api/client'
import { useCompraStore } from '@/store/compraStore'
import { claveMapa } from './useViaje'
import { useSegundosRestantes } from './useSegundosRestantes'

export const MAX_PASAJEROS = 5

export interface AvisoSillas {
  mensaje: string
  /** Sillas que otra persona tomó (se marcan en el mapa) */
  sillas: number[]
}

/**
 * Reserva de sillas del viaje: la primera silla crea la reserva (y arranca el contador),
 * las siguientes la actualizan sin reiniciar el tiempo, y quitar todas la libera.
 */
export function useReserva(viajeId: string, onSillasCambiaron: (sillas: number[]) => void) {
  const queryClient = useQueryClient()
  const reservaGuardada = useCompraStore((s) => s.reserva)
  const guardarReserva = useCompraStore((s) => s.guardarReserva)
  const limpiar = useCompraStore((s) => s.limpiar)
  const [aviso, setAviso] = useState<AvisoSillas | null>(null)
  const [vencidaEnServidor, setVencidaEnServidor] = useState(false)

  const reserva = reservaGuardada?.viajeId === viajeId ? reservaGuardada : null

  // Si quedó una reserva de otro viaje (compra abandonada), se libera.
  useEffect(() => {
    if (reservaGuardada && reservaGuardada.viajeId !== viajeId) {
      compraApi
        .liberar(reservaGuardada.id)
        .catch(() => undefined)
        .finally(() => {
          void queryClient.invalidateQueries({ queryKey: ['viajes'] })
        })
      limpiar()
    }
  }, [reservaGuardada, viajeId, limpiar, queryClient])

  // Al recargar la página se confirma con el servidor que la reserva sigue activa.
  const verificacion = useQuery({
    queryKey: ['reservas', reserva?.id],
    queryFn: () => compraApi.obtenerReserva(reserva!.id),
    enabled: !!reserva,
    staleTime: Infinity,
    retry: false,
  })

  const refrescarMapa = () => queryClient.invalidateQueries({ queryKey: claveMapa(viajeId) })
  const refrescarDisponibilidad = () => {
    void queryClient.invalidateQueries({ queryKey: ['viajes'] })
  }

  const mutacion = useMutation({
    mutationFn: async (sillas: number[]) => {
      if (!reserva) return compraApi.reservar(viajeId, sillas)
      if (sillas.length === 0) {
        await compraApi.liberar(reserva.id)
        return null
      }
      return compraApi.cambiarSillas(reserva.id, sillas)
    },
    onSuccess: (nueva) => {
      setAviso(null)
      if (nueva) guardarReserva(nueva)
      else limpiar()
      onSillasCambiaron(nueva?.sillas ?? [])
      void refrescarMapa()
      refrescarDisponibilidad()
    },
    onError: (e) => {
      const error = leerErrorApi(e)
      if (error.codigo === 'RESERVA_EXPIRADA') {
        setVencidaEnServidor(true)
        return
      }
      const sillas = (error.detalles?.sillas as number[] | undefined) ?? []
      setAviso({ mensaje: error.mensaje, sillas })
      if (error.codigo === 'SILLA_OCUPADA') refrescarMapa()
    },
  })

  const sillas = reserva?.sillas ?? []
  const segundos = useSegundosRestantes(reserva?.expiraEn)
  const errorVerificacion = verificacion.error ? leerErrorApi(verificacion.error) : null
  const expiradaAlVerificar =
    errorVerificacion?.codigo === 'RESERVA_EXPIRADA' ||
    errorVerificacion?.estado === 410 ||
    errorVerificacion?.estado === 404
  const vencida = !!reserva && (segundos === 0 || vencidaEnServidor || expiradaAlVerificar)

  const alternar = (silla: number) => {
    if (mutacion.isPending || vencida) return
    const yaEsMia = sillas.includes(silla)
    if (!yaEsMia && sillas.length >= MAX_PASAJEROS) {
      setAviso({ mensaje: `Máximo ${MAX_PASAJEROS} pasajeros por compra.`, sillas: [] })
      return
    }
    const nuevas = yaEsMia ? sillas.filter((s) => s !== silla) : [...sillas, silla].sort((a, b) => a - b)
    mutacion.mutate(nuevas)
  }

  /** Tras vencer: olvidar la reserva y volver a elegir sobre el mapa actualizado. */
  const empezarDeNuevo = () => {
    limpiar()
    setVencidaEnServidor(false)
    setAviso(null)
    onSillasCambiaron([])
    refrescarMapa()
  }

  /** El usuario abandona la compra: liberar las sillas para otros. */
  const abandonar = async () => {
    const idReserva = reserva?.id
    limpiar()
    if (idReserva) {
      await compraApi.liberar(idReserva).catch(() => undefined)
      refrescarDisponibilidad()
    }
  }

  return {
    reserva,
    sillas,
    segundos,
    vencida,
    aviso,
    cerrarAviso: () => setAviso(null),
    alternar,
    procesando: mutacion.isPending ? mutacion.variables : null,
    empezarDeNuevo,
    abandonar,
  }
}
