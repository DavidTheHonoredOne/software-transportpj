import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import {
  compraApi,
  formatearCodigoCompra,
  guardarContextoPagoPendiente,
  leerContextoPagoPendiente,
  limpiarContextoPagoPendiente,
  urlRetomarPago,
} from '@/api/compra'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Insignia } from '@/components/Insignia'
import { dayjs, formatearFechaCorta, formatearHora } from '@/lib/fechas'
import { formatearPrecio, formatearSilla } from '@/lib/formato'
import { emitirToast } from '@/lib/toasts'
import { useCompraStore } from '@/store/compraStore'
import { useSesionStore } from '@/store/sesionStore'
import type { PagoPendienteResumen } from '@/types'
import { clavePagosPendientes, clavePagosPendientesUsuario, clavesCompras } from '../hooks/useTiquetes'
import { InsigniaFecha } from './InsigniaFecha'

const RETRASO_INICIAL_VENCIMIENTO_MS = 1_500
const INTERVALO_REINTENTO_VENCIMIENTO_MS = 4_000
const MAX_REINTENTOS_VENCIMIENTO = 4

interface TarjetaPagoPendienteProps {
  pago: PagoPendienteResumen
  ahora: number
  onPagoAprobado: () => void
}

function formatearCuentaRegresiva(segundos: number): string {
  const min = Math.floor(segundos / 60)
  const seg = segundos % 60
  return `Expira en ${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`
}

/** Tarjeta de un intento de pago pendiente en "Mis tiquetes". */
export function TarjetaPagoPendiente({ pago, ahora, onPagoAprobado }: TarjetaPagoPendienteProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const usuarioId = useSesionStore((s) => s.usuario?.id ?? null)
  const reservaStore = useCompraStore((s) => s.reserva)
  const limpiarCompra = useCompraStore((s) => s.limpiar)
  const [errorCancelacion, setErrorCancelacion] = useState<string | null>(null)
  const [sincronizacion, setSincronizacion] = useState<{ clave: string; intentos: number }>({
    clave: '',
    intentos: 0,
  })
  const enVueloRef = useRef(false)

  const claveIntento = `${pago.idPago}:${pago.expiraEn}`
  const segundosRestantes = Math.max(0, dayjs(pago.expiraEn).unix() - ahora)
  const intentosRealizados = sincronizacion.clave === claveIntento ? sincronizacion.intentos : 0
  const yaSincronizadoTrasVencer = intentosRealizados >= MAX_REINTENTOS_VENCIMIENTO

  useEffect(() => {
    if (segundosRestantes > 0 || yaSincronizadoTrasVencer) return

    let cancelado = false
    const esperaMs =
      intentosRealizados === 0 ? RETRASO_INICIAL_VENCIMIENTO_MS : INTERVALO_REINTENTO_VENCIMIENTO_MS

    const timer = window.setTimeout(() => {
      if (cancelado || enVueloRef.current) return
      enVueloRef.current = true
      void queryClient
        .refetchQueries({ queryKey: clavePagosPendientesUsuario(usuarioId), exact: true })
        .finally(() => {
          enVueloRef.current = false
          void queryClient.invalidateQueries({ queryKey: clavesCompras.todas })
          void queryClient.invalidateQueries({ queryKey: ['viajes'] })
          void queryClient.invalidateQueries({ queryKey: ['reservas'] })
          if (!cancelado) {
            setSincronizacion((prev) => ({
              clave: claveIntento,
              intentos: (prev.clave === claveIntento ? prev.intentos : 0) + 1,
            }))
          }
        })
    }, esperaMs)

    return () => {
      cancelado = true
      window.clearTimeout(timer)
    }
  }, [
    segundosRestantes,
    yaSincronizadoTrasVencer,
    intentosRealizados,
    claveIntento,
    queryClient,
    usuarioId,
  ])

  const sillasTexto = pago.sillas.map((s) => formatearSilla(s)).join(', ')
  const metodoTexto = pago.metodo === 'PSE' ? 'PSE' : 'Tarjeta'
  const tiempoTexto =
    segundosRestantes > 0
      ? formatearCuentaRegresiva(segundosRestantes)
      : yaSincronizadoTrasVencer
        ? 'Vencido'
        : 'Tiempo vencido · actualizando...'

  const mutacionCancelar = useMutation({
    mutationFn: () => compraApi.cancelarPagoPendiente(pago.idPago),
    onSuccess: (respuesta) => {
      setErrorCancelacion(null)
      const ctx = leerContextoPagoPendiente()
      if (ctx.pagoId === pago.idPago || ctx.codigoCompra === pago.codigoCompra) {
        limpiarContextoPagoPendiente()
      }
      if (reservaStore && formatearCodigoCompra(reservaStore.id) === pago.codigoCompra) {
        limpiarCompra()
      }

      void queryClient.invalidateQueries({ queryKey: clavePagosPendientes })
      void queryClient.invalidateQueries({ queryKey: clavesCompras.todas })
      void queryClient.invalidateQueries({ queryKey: ['viajes'] })
      void queryClient.invalidateQueries({ queryKey: ['reservas'] })

      if (respuesta.accion === 'APROBADO') {
        emitirToast(respuesta.mensaje || '¡Tu pago ya fue aprobado! Tus tiquetes están listos.')
        onPagoAprobado()
        return
      }
      emitirToast(respuesta.mensaje || 'Intento de pago cancelado. Ya puedes elegir tus sillas nuevamente.')
    },
    onError: (e) => {
      setErrorCancelacion(leerErrorApi(e).mensaje)
    },
  })

  const retomar = () => {
    guardarContextoPagoPendiente({
      pagoId: pago.idPago,
      compraId: pago.codigoCompra,
      codigoCompra: pago.codigoCompra,
      viajeId: pago.idViaje,
      redirectUrl: pago.urlPasarela,
      usuarioId,
    })
    navigate(urlRetomarPago(pago.codigoCompra, pago.idPago))
  }

  return (
    <article className="box-border rounded-tarjeta border border-borde bg-white px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <InsigniaFecha iso={pago.fechaSalida} />

          <div className="min-w-[180px] flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[17px] font-bold text-oscuro">
                {pago.origen} → {pago.destino}
              </h2>
              <span className="text-xs font-semibold text-gris">({pago.codigoCompra})</span>
            </div>
            <p className="mt-0.5 text-sm text-gris">
              {formatearFechaCorta(pago.fechaSalida)} · {formatearHora(pago.fechaSalida)} ·{' '}
              {pago.sillas.length === 1 ? 'Silla' : 'Sillas'} {sillasTexto}
            </p>
            <p className="mt-1 text-sm font-semibold text-oscuro">
              {formatearPrecio(pago.total)} <span className="font-normal text-gris">· Método: {metodoTexto}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start gap-1 sm:min-w-[165px]">
          <Insignia tono={segundosRestantes === 0 && yaSincronizadoTrasVencer ? 'gris' : 'naranja'}>
            {segundosRestantes === 0 && yaSincronizadoTrasVencer ? 'Vencido' : 'Pago pendiente'}
          </Insignia>
          <p className="text-[13px] text-gris">{tiempoTexto}</p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <Boton
            tamano="sm"
            multilinea
            className="w-full sm:w-auto"
            onClick={retomar}
            disabled={mutacionCancelar.isPending}
          >
            Retomar / verificar pago
          </Boton>
          <Boton
            variante="peligroBorde"
            tamano="sm"
            multilinea
            className="w-full sm:w-auto"
            cargando={mutacionCancelar.isPending}
            onClick={() => {
              setErrorCancelacion(null)
              mutacionCancelar.mutate()
            }}
          >
            Cancelar intento
          </Boton>
        </div>
      </div>

      {errorCancelacion && (
        <Aviso tono="advertencia" className="mt-3" titulo="No pudimos cancelar este intento ahora">
          <p>{errorCancelacion}</p>
        </Aviso>
      )}
    </article>
  )
}
