import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import {
  compraApi,
  extraerDetallePagoPendiente,
  formatearCodigoCompra,
  guardarContextoPagoPendiente,
  leerContextoPagoPendiente,
  limpiarContextoPagoPendiente,
  tienePagoPendienteParaReserva,
  urlRetomarPago,
} from '@/api/compra'
import { leerErrorApi } from '@/api/client'
import { useCompraStore } from '@/store/compraStore'
import { useSesionStore } from '@/store/sesionStore'
import { emitirToast } from '@/lib/toasts'
import type { DetallePagoPendiente } from '@/types'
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
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const usuarioId = useSesionStore((s) => s.usuario?.id ?? null)
  const reservaGuardada = useCompraStore((s) => s.reserva)
  const guardarReserva = useCompraStore((s) => s.guardarReserva)
  const limpiar = useCompraStore((s) => s.limpiar)
  const [aviso, setAviso] = useState<AvisoSillas | null>(null)
  const [vencidaEnServidor, setVencidaEnServidor] = useState(false)
  const [pagoPendienteError, setPagoPendienteError] = useState<DetallePagoPendiente | null>(null)
  const [errorCancelacion, setErrorCancelacion] = useState<string | null>(null)

  const reserva = reservaGuardada?.viajeId === viajeId ? reservaGuardada : null

  // Si quedó una reserva de otro viaje (compra abandonada), se libera salvo que tenga un pago pendiente abierto.
  useEffect(() => {
    if (
      reservaGuardada &&
      reservaGuardada.viajeId !== viajeId &&
      !tienePagoPendienteParaReserva(reservaGuardada.id, reservaGuardada.viajeId, usuarioId)
    ) {
      compraApi
        .liberar(reservaGuardada.id)
        .catch(() => undefined)
        .finally(() => {
          void queryClient.invalidateQueries({ queryKey: ['viajes'] })
        })
      limpiar()
    }
  }, [reservaGuardada, viajeId, usuarioId, limpiar, queryClient])

  // Al cargar o volver a la página se confirma con el servidor que la reserva sigue activa y si tiene pago pendiente.
  const verificacion = useQuery({
    queryKey: ['reservas', reserva?.id],
    queryFn: () => compraApi.obtenerReserva(reserva!.id),
    enabled: !!reserva,
    staleTime: 0,
    retry: false,
  })

  // Detecta pagos pendientes activos del usuario incluso si cerró la pestaña y perdió sessionStorage.
  const pendientesUsuario = useQuery({
    queryKey: ['pagos', 'pendientes', usuarioId],
    queryFn: () => compraApi.listarPagosPendientes(),
    enabled: usuarioId !== null,
    staleTime: 0,
    retry: false,
  })

  const refrescarMapa = () => queryClient.invalidateQueries({ queryKey: claveMapa(viajeId) })
  const refrescarDisponibilidad = () => {
    void queryClient.invalidateQueries({ queryKey: ['viajes'] })
  }

  const sillas = reserva?.sillas ?? []

  const mutacion = useMutation({
    mutationFn: async (nuevasSillas: number[]) => {
      if (!reserva) return compraApi.reservar(viajeId, nuevasSillas)
      if (nuevasSillas.length === 0) {
        await compraApi.liberar(reserva.id)
        return null
      }
      return compraApi.cambiarSillas(reserva.id, nuevasSillas)
    },
    onSuccess: (nueva, pedidas) => {
      setAviso(null)
      setPagoPendienteError(null)
      setErrorCancelacion(null)
      const agregada = nueva ? pedidas.find((s) => !sillas.includes(s)) : undefined
      if (agregada !== undefined) emitirToast(`Silla ${agregada} apartada para ti.`)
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
      if (error.codigo === 'PAGO_PENDIENTE') {
        setErrorCancelacion(null)
        setPagoPendienteError(extraerDetallePagoPendiente(error.detalles))
        setAviso({ mensaje: error.mensaje, sillas: [] })
        void queryClient.invalidateQueries({ queryKey: ['pagos', 'pendientes'] })
        return
      }
      const sillasOcupadas = (error.detalles?.sillas as number[] | undefined) ?? []
      setAviso({ mensaje: error.mensaje, sillas: sillasOcupadas })
      if (error.codigo === 'SILLA_OCUPADA') void refrescarMapa()
    },
  })

  const segundos = useSegundosRestantes(reserva?.expiraEn)
  const errorVerificacion = verificacion.error ? leerErrorApi(verificacion.error) : null
  useEffect(() => {
    if (errorVerificacion?.estado === 403) {
      limpiarContextoPagoPendiente()
      limpiar()
    }
  }, [errorVerificacion?.estado, limpiar])
  const expiradaAlVerificar =
    errorVerificacion?.codigo === 'RESERVA_EXPIRADA' ||
    errorVerificacion?.estado === 410 ||
    errorVerificacion?.estado === 404
  const vencida = !!reserva && (segundos === 0 || vencidaEnServidor || expiradaAlVerificar)

  const pendienteDesdeReserva = !vencida
    ? extraerDetallePagoPendiente(verificacion.data?.pagoPendiente ?? verificacion.data?.detalles)
    : null

  const itemListaPendientes = !vencida
    ? (pendientesUsuario.data?.find((p) => p.idViaje === viajeId) ?? pendientesUsuario.data?.[0] ?? null)
    : null

  const pendienteDesdeListado: DetallePagoPendiente | null = itemListaPendientes
    ? {
        idPago: itemListaPendientes.idPago,
        codigoCompra: itemListaPendientes.codigoCompra,
        metodo: itemListaPendientes.metodo,
        urlPasarela: itemListaPendientes.urlPasarela,
        expiraEn: itemListaPendientes.expiraEn,
        total: itemListaPendientes.total,
        idViaje: itemListaPendientes.idViaje,
      }
    : null

  const pendienteDesdeStorage: DetallePagoPendiente | null = (() => {
    if (vencida || !reserva || !tienePagoPendienteParaReserva(reserva.id, viajeId, usuarioId)) {
      return null
    }
    const ctx = leerContextoPagoPendiente()
    if (!ctx.pagoId) return null
    return {
      idPago: ctx.pagoId,
      codigoCompra: ctx.codigoCompra ?? formatearCodigoCompra(reserva.id) ?? reserva.id,
      metodo: 'PSE',
      urlPasarela: ctx.redirectUrl,
      expiraEn: reserva.expiraEn,
      idViaje: viajeId,
      reservaId: reserva.id,
    }
  })()

  const pagoPendiente =
    pagoPendienteError ?? pendienteDesdeReserva ?? pendienteDesdeListado ?? pendienteDesdeStorage

  const mutacionCancelarPago = useMutation({
    mutationFn: (idPago: string) => compraApi.cancelarPagoPendiente(idPago),
    onSuccess: (respuesta) => {
      setErrorCancelacion(null)
      setPagoPendienteError(null)
      setAviso(null)
      limpiarContextoPagoPendiente()
      limpiar()
      onSillasCambiaron([])
      void refrescarMapa()
      refrescarDisponibilidad()
      void queryClient.invalidateQueries({ queryKey: ['pagos', 'pendientes'] })
      void queryClient.invalidateQueries({ queryKey: ['reservas'] })
      void queryClient.invalidateQueries({ queryKey: ['compras'] })

      if (respuesta.accion === 'APROBADO') {
        emitirToast(respuesta.mensaje || '¡Tu pago ya fue aprobado! Tus tiquetes están listos.')
        navigate('/mis-tiquetes', { replace: true })
        return
      }
      emitirToast(respuesta.mensaje || 'Intento de pago cancelado. Ya puedes elegir tus sillas nuevamente.')
    },
    onError: (e) => {
      setErrorCancelacion(leerErrorApi(e).mensaje)
    },
  })

  const retomarPago = () => {
    if (!pagoPendiente) return
    const ctxPrevio = leerContextoPagoPendiente()
    const redirectPrevioMismoPago =
      ctxPrevio.pagoId === pagoPendiente.idPago ? ctxPrevio.redirectUrl : null
    guardarContextoPagoPendiente({
      pagoId: pagoPendiente.idPago,
      compraId: reserva?.id ?? pagoPendiente.reservaId ?? pagoPendiente.codigoCompra,
      codigoCompra: pagoPendiente.codigoCompra,
      viajeId: pagoPendiente.idViaje ?? viajeId,
      redirectUrl: pagoPendiente.urlPasarela ?? redirectPrevioMismoPago ?? null,
      usuarioId,
    })
    navigate(urlRetomarPago(pagoPendiente.codigoCompra, pagoPendiente.idPago))
  }

  const cancelarPagoPendiente = () => {
    if (!pagoPendiente || mutacionCancelarPago.isPending) return
    setErrorCancelacion(null)
    mutacionCancelarPago.mutate(pagoPendiente.idPago)
  }

  const alternar = (silla: number) => {
    if (mutacion.isPending || mutacionCancelarPago.isPending || vencida) return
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
    limpiarContextoPagoPendiente()
    limpiar()
    setVencidaEnServidor(false)
    setPagoPendienteError(null)
    setErrorCancelacion(null)
    setAviso(null)
    onSillasCambiaron([])
    void refrescarMapa()
  }

  /** El usuario abandona la compra: liberar las sillas para otros. */
  const abandonar = async () => {
    const idReserva = reserva?.id
    if (pagoPendiente) {
      return
    }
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
    pagoPendiente,
    cancelandoPago: mutacionCancelarPago.isPending,
    errorCancelacion,
    retomarPago,
    cancelarPagoPendiente,
    cerrarAviso: () => setAviso(null),
    alternar,
    procesando: mutacion.isPending ? mutacion.variables : null,
    empezarDeNuevo,
    abandonar,
  }
}
