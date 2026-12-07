import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import { CLAVE_PAGO_PSE_PENDIENTE, compraApi } from '@/api/compra'
import { leerErrorApi } from '@/api/client'
import { BotonEnlace } from '@/components/BotonEnlace'
import { Contenedor } from '@/components/Contenedor'
import { Icono } from '@/components/Icono'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { PagoPendiente } from '@/features/compra/componentes/PagoPendiente'

const MAX_INTENTOS_RETORNO_FALLIDO = 3

interface ContextoPagoPse {
  pagoId: string | null
  viajeId: string | null
}

function leerContextoPago(queryPagoId: string | null): ContextoPagoPse {
  let pagoId: string | null = null
  let viajeId: string | null = null

  const guardado = sessionStorage.getItem(CLAVE_PAGO_PSE_PENDIENTE)
  if (guardado) {
    try {
      const parsed: unknown = JSON.parse(guardado)
      if (typeof parsed === 'object' && parsed !== null) {
        const reg = parsed as Record<string, unknown>
        if (typeof reg.pagoId === 'string' && reg.pagoId.trim().length > 0) {
          pagoId = reg.pagoId.trim()
        }
        if (typeof reg.viajeId === 'string' && reg.viajeId.trim().length > 0) {
          viajeId = reg.viajeId.trim()
        }
      } else if (typeof parsed === 'string' && parsed.trim().length > 0) {
        pagoId = parsed.trim()
      }
    } catch {
      if (guardado.trim().length > 0) {
        pagoId = guardado.trim()
      }
    }
  }

  if (!pagoId && queryPagoId && queryPagoId.trim().length > 0) {
    pagoId = queryPagoId.trim()
  }

  return { pagoId, viajeId }
}

function esRetornoFallidoMercadoPago(statusParam: string, paymentIdParam: string): boolean {
  if (statusParam === 'rejected' || statusParam === 'failure' || statusParam === 'null') {
    return true
  }
  return statusParam.length === 0 && paymentIdParam === 'null'
}

/** Vista puente de retorno desde la pasarela bancaria PSE (/pago/respuesta). */
export function PagoRespuesta() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [contexto] = useState<ContextoPagoPse>(() =>
    leerContextoPago(searchParams.get('pagoId')),
  )

  const mpStatus = (searchParams.get('status') ?? searchParams.get('collection_status') ?? '')
    .trim()
    .toLowerCase()
  const mpPaymentId = (searchParams.get('payment_id') ?? '').trim()
  const retornoFallidoMp = esRetornoFallidoMercadoPago(mpStatus, mpPaymentId)

  const [intentos, setIntentos] = useState(0)

  const consulta = useQuery({
    queryKey: ['pagos', 'respuesta', contexto.pagoId],
    queryFn: async () => {
      const resultado = await compraApi.obtenerPago(contexto.pagoId!)
      setIntentos((n) => n + 1)
      return resultado
    },
    enabled: contexto.pagoId !== null,
    refetchInterval: (q) => {
      const estado = q.state.data?.estado
      if (estado === 'aprobado' || estado === 'rechazado') return false
      if (retornoFallidoMp && q.state.dataUpdateCount >= MAX_INTENTOS_RETORNO_FALLIDO) return false
      return 2000
    },
  })

  const pago = consulta.data
  const rechazadoPorRetornoMp =
    retornoFallidoMp &&
    pago?.estado === 'pendiente' &&
    intentos >= MAX_INTENTOS_RETORNO_FALLIDO
  const mostrarRechazado = pago?.estado === 'rechazado' || rechazadoPorRetornoMp

  useEffect(() => {
    if (!pago) return
    if (pago.estado === 'aprobado') {
      sessionStorage.removeItem(CLAVE_PAGO_PSE_PENDIENTE)
      const destino = pago.compraId ? `/compra/confirmacion/${pago.compraId}` : '/mis-tiquetes'
      navigate(destino, { replace: true })
    } else if (mostrarRechazado) {
      sessionStorage.removeItem(CLAVE_PAGO_PSE_PENDIENTE)
    }
  }, [pago, mostrarRechazado, navigate])

  if (!contexto.pagoId) {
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
            Si ya completaste el pago en tu banco, revisa tus tiquetes en unos instantes.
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
            <p>{pago?.mensaje ?? 'El pago fue rechazado o cancelado en Mercado Pago.'}</p>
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
        <div className="mt-2 flex justify-center">
          <BotonEnlace to="/mis-tiquetes" variante="secundario">
            Ir a mis tiquetes
          </BotonEnlace>
        </div>
      </div>
    </Contenedor>
  )
}
