import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import {
  compraApi,
  leerContextoPagoPendiente,
  limpiarContextoPagoPendiente,
  type ContextoPagoPsePendiente,
} from '@/api/compra'
import { leerErrorApi } from '@/api/client'
import { Boton } from '@/components/Boton'
import { BotonEnlace } from '@/components/BotonEnlace'
import { Contenedor } from '@/components/Contenedor'
import { Icono } from '@/components/Icono'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { PagoPendiente } from '@/features/compra/componentes/PagoPendiente'
import { useSesionStore } from '@/store/sesionStore'

const MAX_INTENTOS_RETORNO_FALLIDO = 3
const INTERVALO_POLLING_MS = 4_000
const DURACION_MAX_POLLING_MS = 10 * 60 * 1_000

function esRetornoFallidoMercadoPago(searchParams: URLSearchParams): boolean {
  const status = (searchParams.get('status') ?? '').trim().toLowerCase()
  const collectionStatus = (searchParams.get('collection_status') ?? '').trim().toLowerCase()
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

/** Vista puente de confirmación y retorno desde la pasarela bancaria PSE (/pago/respuesta). */
export function PagoRespuesta() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const usuarioId = useSesionStore((s) => s.usuario?.id ?? null)
  const [contexto] = useState<ContextoPagoPsePendiente>(() =>
    leerContextoPagoPendiente(searchParams.get('pagoId')),
  )
  const perteneceAOtraSesion = Boolean(
    contexto.usuarioId && usuarioId && contexto.usuarioId !== usuarioId,
  )
  const [iniciadoEn] = useState(() => Date.now())
  const [tiempoAgotado, setTiempoAgotado] = useState(false)
  const [intentos, setIntentos] = useState(0)

  const mpPaymentId = (searchParams.get('payment_id') ?? '').trim()
  const retornoFallidoMp = esRetornoFallidoMercadoPago(searchParams)

  const consulta = useQuery({
    queryKey: ['pagos', 'respuesta', contexto.pagoId],
    queryFn: async () => {
      const resultado = await compraApi.obtenerPago(contexto.pagoId!)
      setIntentos((n) => n + 1)
      return resultado
    },
    enabled: contexto.pagoId !== null && !perteneceAOtraSesion,
    retry: false,
    refetchInterval: (q) => {
      if (esErrorPagoInaccesible(q.state.error)) return false
      const estado = q.state.data?.estado
      if (estado === 'aprobado' || estado === 'rechazado') return false
      if (retornoFallidoMp && q.state.dataUpdateCount >= MAX_INTENTOS_RETORNO_FALLIDO) return false
      if (tiempoAgotado || Date.now() - iniciadoEn >= DURACION_MAX_POLLING_MS) return false
      return INTERVALO_POLLING_MS
    },
  })

  const { refetch } = consulta
  const pago = consulta.data
  const estadoActual = pago?.estado
  const errorInaccesible = perteneceAOtraSesion || esErrorPagoInaccesible(consulta.error)

  useEffect(() => {
    if (errorInaccesible) {
      limpiarContextoPagoPendiente()
    }
  }, [errorInaccesible])

  // Detiene el polling al cumplirse los 10 minutos de vigencia de la reserva y ejecuta una verificación final.
  useEffect(() => {
    if (
      !contexto.pagoId ||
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
  }, [contexto.pagoId, errorInaccesible, estadoActual, iniciadoEn, refetch, tiempoAgotado])

  const rechazadoPorRetornoMp =
    retornoFallidoMp &&
    pago?.estado === 'pendiente' &&
    intentos >= MAX_INTENTOS_RETORNO_FALLIDO
  const expiradoSinConfirmacion = tiempoAgotado && pago?.estado === 'pendiente' && !consulta.isFetching
  const mostrarRechazado = pago?.estado === 'rechazado' || rechazadoPorRetornoMp || expiradoSinConfirmacion

  // Reconsulta inmediata al regresar desde la pestaña de Mercado Pago (desactivada si hubo 401/403/404).
  useEffect(() => {
    if (!contexto.pagoId || errorInaccesible || estadoActual === 'aprobado' || mostrarRechazado) {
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
  }, [contexto.pagoId, errorInaccesible, estadoActual, mostrarRechazado, refetch])

  useEffect(() => {
    if (!pago) return
    if (pago.estado === 'aprobado') {
      limpiarContextoPagoPendiente()
      const compraDestino = pago.compraId ?? contexto.compraId
      const destino = compraDestino ? `/compra/confirmacion/${compraDestino}` : '/mis-tiquetes'
      navigate(destino, { replace: true })
    } else if (mostrarRechazado) {
      limpiarContextoPagoPendiente()
    }
  }, [pago, mostrarRechazado, contexto.compraId, navigate])

  if (!contexto.pagoId || errorInaccesible) {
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
                {contexto.viajeId && (
                  <BotonEnlace to={`/compra/${contexto.viajeId}/pago`} anchoCompleto>
                    Intentar de nuevo
                  </BotonEnlace>
                )}
                <BotonEnlace
                  to="/mis-tiquetes"
                  variante={contexto.viajeId ? 'secundario' : 'primario'}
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
        <PagoPendiente />
        <div className="mt-2 flex flex-col items-center gap-2.5">
          <Boton
            variante="secundario"
            tamano="sm"
            cargando={consulta.isFetching}
            onClick={() => void consulta.refetch()}
          >
            Ya completé el pago, verificar ahora
          </Boton>
          {contexto.redirectUrl && (
            <Boton
              variante="enlace"
              tamano="sm"
              onClick={() => window.open(contexto.redirectUrl!, '_blank', 'noopener,noreferrer')}
            >
              Abrir pasarela de Mercado Pago
            </Boton>
          )}
          <BotonEnlace to="/mis-tiquetes" variante="enlace" tamano="sm">
            Ir a mis tiquetes
          </BotonEnlace>
        </div>
      </div>
    </Contenedor>
  )
}
