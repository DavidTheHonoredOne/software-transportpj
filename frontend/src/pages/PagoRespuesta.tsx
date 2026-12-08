import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import {
  compraApi,
  formatearCodigoCompra,
  guardarContextoPagoPendiente,
  leerContextoPagoPendiente,
  limpiarContextoPagoPendiente,
} from '@/api/compra'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { BotonEnlace } from '@/components/BotonEnlace'
import { CargandoPagina } from '@/components/CargandoPagina'
import { Contenedor } from '@/components/Contenedor'
import { Icono } from '@/components/Icono'
import { Modal } from '@/components/Modal'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { PagoPendiente } from '@/features/compra/componentes/PagoPendiente'
import { emitirToast } from '@/lib/toasts'
import { useCompraStore } from '@/store/compraStore'
import { useSesionStore } from '@/store/sesionStore'
import type { PagoPendienteResumen } from '@/types'

const MAX_INTENTOS_RETORNO_FALLIDO = 3
const INTERVALO_POLLING_MS = 4_000
const DURACION_MAX_POLLING_MS = 10 * 60 * 1_000

function normalizarParametroMp(valor: string | null): string {
  const limpio = (valor ?? '').trim()
  return limpio.toLowerCase() === 'null' ? '' : limpio
}

function esRetornoFallidoMercadoPago(searchParams: URLSearchParams): boolean {
  const status = normalizarParametroMp(searchParams.get('status')).toLowerCase()
  const collectionStatus = normalizarParametroMp(searchParams.get('collection_status')).toLowerCase()
  return (
    status === 'rejected' ||
    status === 'failure' ||
    collectionStatus === 'rejected' ||
    collectionStatus === 'failure'
  )
}

function esErrorPagoInaccesible(error: unknown): boolean {
  if (!error) return false
  const info = leerErrorApi(error)
  return (
    info.estado === 404 ||
    info.estado === 403 ||
    info.estado === 401 ||
    info.codigo === 'NO_ENCONTRADO' ||
    info.codigo === 'SIN_PERMISO' ||
    info.codigo === 'NO_AUTENTICADO'
  )
}

function extraerCodigoDesdeExternalRef(externalRef: string): string | null {
  const match = /^TRANSP-(\d+)-/i.exec(externalRef.trim())
  return match ? formatearCodigoCompra(match[1]) : null
}

function extraerReservaIdDesdeCodigo(codigoOCadena: string | null | undefined): string | null {
  if (!codigoOCadena) return null
  const limpio = codigoOCadena.trim()
  const matchCodigo = /^TR-0*(\d+)$/i.exec(limpio)
  if (matchCodigo) return matchCodigo[1]
  return /^\d+$/.test(limpio) ? limpio : null
}

function buscarPendienteCoincidente(
  lista: PagoPendienteResumen[] | undefined,
  codigoCompra: string | null,
  pagoId: string | null,
): PagoPendienteResumen | null {
  if (!lista || lista.length === 0) return null
  if (codigoCompra) {
    const upper = codigoCompra.toUpperCase()
    const porCodigo = lista.find((p) => p.codigoCompra.toUpperCase() === upper)
    if (porCodigo) return porCodigo
  }
  if (pagoId) {
    const porId = lista.find((p) => p.idPago === pagoId)
    if (porId) return porId
  }
  if (!codigoCompra && !pagoId && lista.length === 1) {
    return lista[0]
  }
  return null
}

/** Vista puente de confirmación y retorno desde la pasarela bancaria PSE (/pago/respuesta). */
export function PagoRespuesta() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const limpiarCompra = useCompraStore((s) => s.limpiar)
  const [searchParams] = useSearchParams()
  const usuarioId = useSesionStore((s) => s.usuario?.id ?? null)

  const queryPagoId = normalizarParametroMp(searchParams.get('pagoId')) || null
  const queryCodigoCompra = normalizarParametroMp(searchParams.get('codigoCompra')) || null
  const externalRef = normalizarParametroMp(searchParams.get('external_reference'))
  const codigoSolicitado =
    formatearCodigoCompra(queryCodigoCompra) ?? extraerCodigoDesdeExternalRef(externalRef)

  const contexto = leerContextoPagoPendiente(queryPagoId, codigoSolicitado)
  const perteneceAOtraSesion = Boolean(
    contexto.usuarioId && usuarioId && contexto.usuarioId !== usuarioId,
  )

  const [iniciadoEn] = useState(() => Date.now())
  const [tiempoAgotado, setTiempoAgotado] = useState(false)
  const [intentos, setIntentos] = useState(0)
  const [confirmandoCancelacion, setConfirmandoCancelacion] = useState(false)
  const [cancelandoIntento, setCancelandoIntento] = useState(false)
  const [errorCancelacion, setErrorCancelacion] = useState<string | null>(null)

  const cancelacionActiva = confirmandoCancelacion || cancelandoIntento

  const mpPaymentId = normalizarParametroMp(searchParams.get('payment_id'))
  const retornoFallidoMp = esRetornoFallidoMercadoPago(searchParams)

  const necesitaRecuperarContexto =
    !perteneceAOtraSesion &&
    (!contexto.pagoId || !contexto.redirectUrl || !contexto.viajeId)

  const consultaPendientes = useQuery({
    queryKey: ['pagos', 'pendientes', usuarioId],
    queryFn: () => compraApi.listarPagosPendientes(),
    enabled: necesitaRecuperarContexto && usuarioId !== null,
    staleTime: 0,
    retry: false,
  })

  const pendienteRecuperado = buscarPendienteCoincidente(
    consultaPendientes.data,
    codigoSolicitado ?? contexto.codigoCompra,
    contexto.pagoId,
  )

  const pagoIdEfectivo = contexto.pagoId ?? pendienteRecuperado?.idPago ?? null
  const codigoCompraEfectivo =
    codigoSolicitado ??
    contexto.codigoCompra ??
    pendienteRecuperado?.codigoCompra ??
    formatearCodigoCompra(contexto.compraId)
  const reservaIdCandidata = extraerReservaIdDesdeCodigo(codigoCompraEfectivo ?? contexto.compraId)

  const consulta = useQuery({
    queryKey: ['pagos', 'respuesta', pagoIdEfectivo],
    queryFn: async () => {
      const resultado = await compraApi.obtenerPago(pagoIdEfectivo!)
      setIntentos((n) => n + 1)
      return resultado
    },
    enabled: pagoIdEfectivo !== null && !perteneceAOtraSesion,
    retry: false,
    refetchInterval: (q) => {
      if (cancelacionActiva) return false
      if (esErrorPagoInaccesible(q.state.error)) return false
      const estado = q.state.data?.estado
      if (estado === 'aprobado' || estado === 'rechazado') return false
      if (retornoFallidoMp && q.state.dataUpdateCount >= MAX_INTENTOS_RETORNO_FALLIDO) return false
      if (tiempoAgotado || Date.now() - iniciadoEn >= DURACION_MAX_POLLING_MS) return false
      return INTERVALO_POLLING_MS
    },
  })

  // Si el pago ya se había aprobado durante la sincronización de pendientes y no teníamos pagoId en sessionStorage,
  // verificamos la compra por codigoCompra para redirigir directo a la confirmación de tiquetes.
  const consultaCompraConfirmada = useQuery({
    queryKey: ['compras', 'respuesta-confirmada', codigoCompraEfectivo],
    queryFn: () => compraApi.obtenerCompra(codigoCompraEfectivo!),
    enabled:
      !perteneceAOtraSesion &&
      pagoIdEfectivo === null &&
      consultaPendientes.isSuccess &&
      Boolean(codigoCompraEfectivo),
    retry: false,
  })

  // Si Mercado Pago redirigió con ?status=rejected en una pestaña sin sessionStorage y el pago ya sincronizó a RECHAZADO,
  // recuperamos el viajeId de la reserva activa (si sigue vigente) para permitir reintentar de inmediato.
  const consultaReservaReintento = useQuery({
    queryKey: ['reservas', 'respuesta-reintento', reservaIdCandidata],
    queryFn: () => compraApi.obtenerReserva(reservaIdCandidata!),
    enabled:
      !perteneceAOtraSesion &&
      pagoIdEfectivo === null &&
      retornoFallidoMp &&
      consultaPendientes.isSuccess &&
      reservaIdCandidata !== null,
    retry: false,
  })

  const viajeIdEfectivo =
    contexto.viajeId ??
    pendienteRecuperado?.idViaje ??
    (consultaReservaReintento.data?.estado === 'activa' ? consultaReservaReintento.data.viajeId : null)

  const { refetch } = consulta
  const pago = consulta.data
  const estadoActual = pago?.estado
  const redirectUrlEfectiva =
    contexto.redirectUrl ?? pendienteRecuperado?.urlPasarela ?? pago?.redirectUrl ?? null
  const errorInaccesible = perteneceAOtraSesion || esErrorPagoInaccesible(consulta.error)

  useEffect(() => {
    if (errorInaccesible) {
      limpiarContextoPagoPendiente()
    }
  }, [errorInaccesible])

  useEffect(() => {
    if (compraConfirmadaActivaId(consultaCompraConfirmada.data?.estado, consultaCompraConfirmada.data?.id)) {
      limpiarContextoPagoPendiente()
      navigate(`/compra/confirmacion/${consultaCompraConfirmada.data!.id}`, { replace: true })
    }
  }, [consultaCompraConfirmada.data, navigate])

  // Persiste el contexto recuperado (incluyendo urlPasarela) en sessionStorage para reabrir Mercado Pago sin perderlo.
  useEffect(() => {
    if (!pagoIdEfectivo || errorInaccesible || estadoActual === 'aprobado' || estadoActual === 'rechazado') {
      return
    }
    guardarContextoPagoPendiente({
      pagoId: pagoIdEfectivo,
      compraId: contexto.compraId ?? codigoCompraEfectivo ?? pagoIdEfectivo,
      codigoCompra: codigoCompraEfectivo,
      viajeId: viajeIdEfectivo,
      redirectUrl: redirectUrlEfectiva,
      usuarioId,
    })
  }, [
    pagoIdEfectivo,
    contexto.compraId,
    codigoCompraEfectivo,
    viajeIdEfectivo,
    redirectUrlEfectiva,
    usuarioId,
    errorInaccesible,
    estadoActual,
  ])

  // Detiene el polling al cumplirse los 10 minutos de vigencia de la reserva y ejecuta una verificación final.
  useEffect(() => {
    if (
      !pagoIdEfectivo ||
      errorInaccesible ||
      estadoActual === 'aprobado' ||
      estadoActual === 'rechazado' ||
      tiempoAgotado
    ) {
      return
    }
    const restante = Math.max(0, DURACION_MAX_POLLING_MS - (Date.now() - iniciadoEn))
    const timer = window.setTimeout(() => {
      setTiempoAgotado(true)
      void refetch({ cancelRefetch: false })
    }, restante)
    return () => window.clearTimeout(timer)
  }, [pagoIdEfectivo, errorInaccesible, estadoActual, iniciadoEn, refetch, tiempoAgotado])

  const compraConfirmadaActiva = compraConfirmadaActivaId(
    consultaCompraConfirmada.data?.estado,
    consultaCompraConfirmada.data?.id,
  )
  const retornoFallidoSinContexto =
    !errorInaccesible &&
    pagoIdEfectivo === null &&
    retornoFallidoMp &&
    consultaPendientes.isSuccess &&
    !consultaCompraConfirmada.isFetching &&
    !compraConfirmadaActiva
  const rechazadoPorRetornoMp =
    retornoFallidoMp &&
    pago?.estado === 'pendiente' &&
    intentos >= MAX_INTENTOS_RETORNO_FALLIDO
  const expiradoSinConfirmacion = tiempoAgotado && pago?.estado === 'pendiente' && !consulta.isFetching
  const mostrarRechazado =
    pago?.estado === 'rechazado' ||
    rechazadoPorRetornoMp ||
    expiradoSinConfirmacion ||
    retornoFallidoSinContexto

  // Reconsulta inmediata al regresar desde la pestaña de Mercado Pago (desactivada si hubo 401/403/404 o se está cancelando).
  useEffect(() => {
    if (
      !pagoIdEfectivo ||
      errorInaccesible ||
      cancelacionActiva ||
      estadoActual === 'aprobado' ||
      mostrarRechazado
    ) {
      return
    }
    const verificarInmediato = () => {
      void refetch({ cancelRefetch: false })
    }
    const alCambiarVisibilidad = () => {
      if (!document.hidden) {
        verificarInmediato()
      }
    }
    window.addEventListener('focus', verificarInmediato)
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    return () => {
      window.removeEventListener('focus', verificarInmediato)
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
    }
  }, [pagoIdEfectivo, errorInaccesible, cancelacionActiva, estadoActual, mostrarRechazado, refetch])

  useEffect(() => {
    if (!pago) return
    if (pago.estado === 'aprobado') {
      limpiarContextoPagoPendiente()
      const compraDestino = pago.compraId ?? codigoCompraEfectivo ?? contexto.compraId
      const destino = compraDestino ? `/compra/confirmacion/${compraDestino}` : '/mis-tiquetes'
      navigate(destino, { replace: true })
    } else if (mostrarRechazado) {
      limpiarContextoPagoPendiente()
    }
  }, [pago, mostrarRechazado, codigoCompraEfectivo, contexto.compraId, navigate])

  const mutacionCancelar = useMutation({
    mutationFn: (idPago: string) => compraApi.cancelarPagoPendiente(idPago),
    onMutate: () => {
      setCancelandoIntento(true)
    },
    onSuccess: (respuesta) => {
      setConfirmandoCancelacion(false)
      setErrorCancelacion(null)
      limpiarContextoPagoPendiente()
      limpiarCompra()
      void queryClient.invalidateQueries({ queryKey: ['pagos', 'pendientes'] })
      void queryClient.invalidateQueries({ queryKey: ['viajes'] })
      void queryClient.invalidateQueries({ queryKey: ['reservas'] })
      void queryClient.invalidateQueries({ queryKey: ['compras'] })

      if (respuesta.accion === 'APROBADO') {
        emitirToast(respuesta.mensaje || '¡Tu pago ya fue aprobado! Tus tiquetes están listos.')
        const destinoAprobado = respuesta.codigoCompra
          ? `/compra/confirmacion/${respuesta.codigoCompra}`
          : '/mis-tiquetes'
        navigate(destinoAprobado, { replace: true })
        return
      }

      emitirToast(respuesta.mensaje || 'Intento de pago cancelado. Ya puedes elegir tus sillas nuevamente.')
      navigate(viajeIdEfectivo ? `/compra/${viajeIdEfectivo}` : '/', { replace: true })
    },
    onError: (e) => {
      setErrorCancelacion(leerErrorApi(e).mensaje)
      void refetch({ cancelRefetch: false })
    },
    onSettled: () => {
      setCancelandoIntento(false)
    },
  })

  const abrirPasarela = () => {
    if (!redirectUrlEfectiva) return
    if (pagoIdEfectivo && !errorInaccesible) {
      guardarContextoPagoPendiente({
        pagoId: pagoIdEfectivo,
        compraId: contexto.compraId ?? codigoCompraEfectivo ?? pagoIdEfectivo,
        codigoCompra: codigoCompraEfectivo,
        viajeId: viajeIdEfectivo,
        redirectUrl: redirectUrlEfectiva,
        usuarioId,
      })
    }
    window.location.assign(redirectUrlEfectiva)
  }

  if (
    !pagoIdEfectivo &&
    !errorInaccesible &&
    ((necesitaRecuperarContexto && consultaPendientes.isPending) ||
      consultaCompraConfirmada.isFetching ||
      (retornoFallidoMp && consultaReservaReintento.isFetching))
  ) {
    return <CargandoPagina texto="Verificando tu pago…" />
  }

  if ((!pagoIdEfectivo && !retornoFallidoSinContexto) || errorInaccesible) {
    return (
      <Contenedor className="py-16">
        <div className="mx-auto max-w-lg rounded-tarjeta border border-borde bg-white p-8">
          <TarjetaEstado
            titulo="No encontramos un pago en curso"
            acciones={
              <>
                <BotonEnlace to="/mis-tiquetes" anchoCompleto>
                  Ir a mis tiquetes
                </BotonEnlace>
                <BotonEnlace to="/" variante="secundario" anchoCompleto>
                  Volver al inicio
                </BotonEnlace>
              </>
            }
          >
            {errorInaccesible
              ? 'Este pago ya no está disponible o pertenece a otra sesión. Puedes revisar tus compras confirmadas en Mis tiquetes.'
              : 'Si ya completaste el pago en tu banco, revisa tus tiquetes en unos instantes.'}
          </TarjetaEstado>
        </div>
      </Contenedor>
    )
  }

  if (consulta.isError) {
    return (
      <Contenedor className="py-16">
        <div className="mx-auto max-w-lg rounded-tarjeta border border-borde bg-white p-8">
          <TarjetaEstado
            titulo="No pudimos verificar tu pago"
            acciones={
              <>
                <BotonEnlace to="/mis-tiquetes" anchoCompleto>
                  Ir a mis tiquetes
                </BotonEnlace>
                <BotonEnlace to="/" variante="secundario" anchoCompleto>
                  Volver al inicio
                </BotonEnlace>
              </>
            }
          >
            {leerErrorApi(consulta.error).mensaje}
          </TarjetaEstado>
        </div>
      </Contenedor>
    )
  }

  if (mostrarRechazado) {
    const referenciaMp = mpPaymentId && mpPaymentId !== 'null' ? mpPaymentId : null
    const mensajeRechazo =
      pago?.mensaje ??
      (expiradoSinConfirmacion
        ? 'Se agotó el tiempo de espera sin recibir confirmación del banco.'
        : 'El pago fue rechazado o cancelado en Mercado Pago.')

    return (
      <Contenedor className="py-16">
        <div className="mx-auto max-w-lg rounded-tarjeta border border-borde bg-white p-8">
          <TarjetaEstado
            ilustracion={
              <span className="flex size-14 items-center justify-center rounded-full bg-rojo-claro text-rojo">
                <Icono nombre="x" tamano={26} strokeWidth={2.5} />
              </span>
            }
            titulo="Tu banco no aprobó el pago"
            acciones={
              <>
                {viajeIdEfectivo && (
                  <BotonEnlace to={`/compra/${viajeIdEfectivo}/pago`} anchoCompleto>
                    Intentar de nuevo
                  </BotonEnlace>
                )}
                <BotonEnlace
                  to="/mis-tiquetes"
                  variante={viajeIdEfectivo ? 'secundario' : 'primario'}
                  anchoCompleto
                >
                  Ir a mis tiquetes
                </BotonEnlace>
                <BotonEnlace to="/" variante="secundario" anchoCompleto>
                  Volver al inicio
                </BotonEnlace>
              </>
            }
          >
            <p>{mensajeRechazo}</p>
            {referenciaMp && (
              <p className="mt-2 text-xs text-gris">Referencia de pasarela: {referenciaMp}</p>
            )}
          </TarjetaEstado>
        </div>
      </Contenedor>
    )
  }

  return (
    <Contenedor className="py-16">
      <div className="mx-auto max-w-lg rounded-tarjeta border border-borde bg-white p-8">
        <PagoPendiente urlPasarela={redirectUrlEfectiva} onAbrirPasarela={abrirPasarela} />
        <div className="mt-2 flex flex-col items-center gap-2.5">
          <Boton
            variante="secundario"
            tamano="sm"
            cargando={consulta.isFetching}
            disabled={cancelacionActiva}
            onClick={() => void consulta.refetch()}
          >
            Ya completé el pago, verificar ahora
          </Boton>
          <BotonEnlace to="/mis-tiquetes" variante="enlace" tamano="sm">
            Ir a mis tiquetes
          </BotonEnlace>

          <div className="mt-3 w-full border-t border-borde pt-4 text-center">
            <button
              type="button"
              disabled={consulta.isFetching || cancelacionActiva}
              onClick={() => {
                setErrorCancelacion(null)
                setConfirmandoCancelacion(true)
              }}
              className="text-xs font-semibold text-gris underline-offset-2 hover:text-rojo hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancelar este intento y liberar sillas
            </button>
          </div>
        </div>
      </div>

      <Modal
        abierto={confirmandoCancelacion}
        onCerrar={() => {
          if (!mutacionCancelar.isPending) {
            setConfirmandoCancelacion(false)
            setErrorCancelacion(null)
          }
        }}
        titulo="¿Cancelar este intento de pago?"
        bloqueado={mutacionCancelar.isPending}
      >
        <p className="mt-2 text-[15px] leading-relaxed text-gris">
          Si cerraste la pasarela sin completar el débito, cancelaremos este intento y liberaremos tus sillas de
          inmediato. Si el banco ya aprobó el pago, conservaremos tus tiquetes.
        </p>

        {errorCancelacion && (
          <Aviso tono="advertencia" className="mt-4" titulo="No pudimos cancelar el intento ahora">
            <p>{errorCancelacion}</p>
          </Aviso>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Boton
            variante="secundario"
            onClick={() => {
              setConfirmandoCancelacion(false)
              setErrorCancelacion(null)
            }}
            disabled={mutacionCancelar.isPending}
          >
            Seguir esperando
          </Boton>
          <Boton
            variante="peligro"
            cargando={mutacionCancelar.isPending}
            onClick={() => {
              if (pagoIdEfectivo) {
                mutacionCancelar.mutate(pagoIdEfectivo)
              }
            }}
          >
            Sí, cancelar intento
          </Boton>
        </div>
      </Modal>
    </Contenedor>
  )
}

function compraConfirmadaActivaId(estado: string | undefined, id: string | undefined): boolean {
  return estado === 'activa' && typeof id === 'string' && id.length > 0
}
