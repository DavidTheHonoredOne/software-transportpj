import { useEffect, useRef, useState } from 'react'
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
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Contenedor } from '@/components/Contenedor'
import { EnlaceVolver } from '@/components/EnlaceVolver'
import { Icono } from '@/components/Icono'
import { emitirToast } from '@/lib/toasts'
import { useCompraStore } from '@/store/compraStore'
import { useSesionStore } from '@/store/sesionStore'
import type {
  DetallePagoPendiente,
  MetodoPago,
  Pasajero,
  PagoSolicitud,
  Reserva,
  ViajeResumen,
} from '@/types'
import { useSegundosRestantes } from '../hooks/useSegundosRestantes'
import { claveMapa } from '../hooks/useViaje'
import { FormularioPse, ID_FORM_PSE } from './FormularioPse'
import { FormularioTarjeta, ID_FORM_TARJETA } from './FormularioTarjeta'
import { ModalReservaExpirada } from './ModalReservaExpirada'
import { PagoPendiente } from './PagoPendiente'
import { PagoRechazado } from './PagoRechazado'
import { PanelResumenPago } from './PanelResumenPago'
import { SelectorMetodoPago } from './SelectorMetodoPago'

interface CompraPagoProps {
  viaje: ViajeResumen
  reserva: Reserva
  pasajeros: Pasajero[]
}

/** Paso 3: método de pago, envío a la pasarela y sus resultados (aprobado, rechazado, pendiente). */
export function CompraPago({ viaje, reserva, pasajeros }: CompraPagoProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const limpiar = useCompraStore((s) => s.limpiar)
  const usuarioId = useSesionStore((s) => s.usuario?.id ?? null)
  const [metodo, setMetodo] = useState<MetodoPago>('tarjeta')
  const [pagoPendienteId, setPagoPendienteId] = useState<string | null>(null)
  const [contextoPendiente, setContextoPendiente] = useState(() => leerContextoPagoPendiente())
  const [errorCancelacion, setErrorCancelacion] = useState<string | null>(null)
  const enviandoRef = useRef(false)
  const segundos = useSegundosRestantes(reserva.expiraEn) ?? 0

  useEffect(() => {
    const sincronizar = () => setContextoPendiente(leerContextoPagoPendiente())
    window.addEventListener('focus', sincronizar)
    window.addEventListener('storage', sincronizar)
    return () => {
      window.removeEventListener('focus', sincronizar)
      window.removeEventListener('storage', sincronizar)
    }
  }, [])

  const pendientesUsuario = useQuery({
    queryKey: ['pagos', 'pendientes', usuarioId],
    queryFn: () => compraApi.listarPagosPendientes(),
    enabled: usuarioId !== null,
    staleTime: 0,
    retry: false,
  })

  const irAConfirmacion = (compraId: string) => {
    limpiarContextoPagoPendiente()
    navigate(`/compra/confirmacion/${compraId}`, { replace: true })
  }

  const mutacion = useMutation({
    mutationFn: (solicitud: PagoSolicitud) => compraApi.pagar(solicitud),
    onSuccess: (pago) => {
      setErrorCancelacion(null)
      if (pago.estado === 'aprobado' && pago.compraId) {
        irAConfirmacion(pago.compraId)
        return
      }
      if (pago.estado === 'pendiente') {
        if (pago.redirectUrl) {
          const codigoCompra = pago.compraId ?? formatearCodigoCompra(reserva.id) ?? reserva.id
          const contexto = {
            pagoId: pago.id,
            compraId: reserva.id,
            codigoCompra,
            viajeId: viaje.id,
            redirectUrl: pago.redirectUrl,
            usuarioId,
          }
          guardarContextoPagoPendiente(contexto)
          setContextoPendiente(leerContextoPagoPendiente())
          // Se omite 'noopener' en features porque la especificación HTML fuerza retorno null aun si abrió;
          // anulamos opener inmediatamente después para conservar la protección contra tabnapping.
          const nuevaVentana = window.open(pago.redirectUrl, '_blank')
          if (!nuevaVentana) {
            window.location.assign(pago.redirectUrl)
            return
          }
          nuevaVentana.opener = null
          navigate(urlRetomarPago(codigoCompra, pago.id))
          return
        }
        setPagoPendienteId(pago.id)
      }
    },
    onError: () => {
      setErrorCancelacion(null)
      setContextoPendiente(leerContextoPagoPendiente())
      void queryClient.invalidateQueries({ queryKey: ['pagos', 'pendientes'] })
    },
    onSettled: () => {
      enviandoRef.current = false
    },
  })

  // PSE simulado (sin redirectUrl): consultar a la pasarela hasta que el pago deje de estar pendiente.
  const consulta = useQuery({
    queryKey: ['pagos', pagoPendienteId],
    queryFn: () => compraApi.obtenerPago(pagoPendienteId!),
    enabled: pagoPendienteId !== null,
    refetchInterval: (q) =>
      q.state.data?.estado === 'aprobado' || q.state.data?.estado === 'rechazado' ? false : 1500,
  })
  const pagoConsultado = consulta.data
  useEffect(() => {
    if (pagoConsultado?.estado === 'aprobado' && pagoConsultado.compraId) {
      limpiarContextoPagoPendiente()
      navigate(`/compra/confirmacion/${pagoConsultado.compraId}`, { replace: true })
    }
  }, [pagoConsultado, navigate])

  const pago = pagoPendienteId ? (consulta.data ?? mutacion.data) : mutacion.data
  const errorPago = mutacion.error ? leerErrorApi(mutacion.error) : null
  const vista = pago?.estado === 'pendiente' ? 'pendiente' : pago?.estado === 'rechazado' ? 'rechazado' : 'formulario'
  const vencida =
    errorPago?.codigo === 'RESERVA_EXPIRADA' || (segundos === 0 && vista !== 'pendiente' && pago?.estado !== 'aprobado')

  const codigoReservaActual = formatearCodigoCompra(reserva.id)
  const hayPagoPendienteStorage =
    !vencida && tienePagoPendienteParaReserva(reserva.id, viaje.id, usuarioId)
  const contextoEsDeEstaSesion =
    Boolean(contextoPendiente.pagoId) &&
    (!contextoPendiente.usuarioId || (usuarioId !== null && contextoPendiente.usuarioId === usuarioId))

  const detalleDesdeError =
    errorPago?.codigo === 'PAGO_PENDIENTE' ? extraerDetallePagoPendiente(errorPago.detalles) : null

  const itemListado = !vencida
    ? (pendientesUsuario.data?.find(
        (p) =>
          (codigoReservaActual !== null && p.codigoCompra === codigoReservaActual) || p.idViaje === viaje.id,
      ) ?? null)
    : null

  const detalleDesdeListado: DetallePagoPendiente | null = itemListado
    ? {
        idPago: itemListado.idPago,
        codigoCompra: itemListado.codigoCompra,
        metodo: itemListado.metodo,
        urlPasarela: itemListado.urlPasarela,
        expiraEn: itemListado.expiraEn,
        total: itemListado.total,
        idViaje: itemListado.idViaje,
      }
    : null

  const detalleDesdeStorage: DetallePagoPendiente | null =
    hayPagoPendienteStorage && contextoEsDeEstaSesion && contextoPendiente.pagoId
      ? {
          idPago: contextoPendiente.pagoId,
          codigoCompra: contextoPendiente.codigoCompra ?? codigoReservaActual ?? reserva.id,
          metodo: 'PSE',
          urlPasarela: contextoPendiente.redirectUrl,
          expiraEn: reserva.expiraEn,
          idViaje: viaje.id,
          reservaId: reserva.id,
        }
      : null

  const detallePendiente =
    detalleDesdeError ??
    detalleDesdeListado ??
    extraerDetallePagoPendiente(reserva.pagoPendiente ?? reserva.detalles) ??
    detalleDesdeStorage

  const mutacionCancelar = useMutation({
    mutationFn: (idPago: string) => compraApi.cancelarPagoPendiente(idPago),
    onSuccess: (respuesta) => {
      setErrorCancelacion(null)
      mutacion.reset()
      limpiarContextoPagoPendiente()
      setContextoPendiente(leerContextoPagoPendiente())
      limpiar()
      void queryClient.invalidateQueries({ queryKey: claveMapa(viaje.id) })
      void queryClient.invalidateQueries({ queryKey: ['viajes'] })
      void queryClient.invalidateQueries({ queryKey: ['pagos', 'pendientes'] })
      void queryClient.invalidateQueries({ queryKey: ['reservas'] })
      void queryClient.invalidateQueries({ queryKey: ['compras'] })

      if (respuesta.accion === 'APROBADO') {
        emitirToast(respuesta.mensaje || '¡Tu pago ya fue aprobado! Tus tiquetes están listos.')
        navigate('/mis-tiquetes', { replace: true })
        return
      }
      emitirToast(respuesta.mensaje || 'Intento de pago cancelado. Ya puedes elegir tus sillas nuevamente.')
      navigate(`/compra/${viaje.id}`, { replace: true })
    },
    onError: (e) => {
      setErrorCancelacion(leerErrorApi(e).mensaje)
    },
  })

  const retomarPago = () => {
    if (!detallePendiente) return
    const redirectPrevioMismoPago =
      contextoPendiente.pagoId === detallePendiente.idPago ? contextoPendiente.redirectUrl : null
    guardarContextoPagoPendiente({
      pagoId: detallePendiente.idPago,
      compraId: reserva.id,
      codigoCompra: detallePendiente.codigoCompra,
      viajeId: detallePendiente.idViaje ?? viaje.id,
      redirectUrl: detallePendiente.urlPasarela ?? redirectPrevioMismoPago ?? null,
      usuarioId,
    })
    setContextoPendiente(leerContextoPagoPendiente())
    navigate(urlRetomarPago(detallePendiente.codigoCompra, detallePendiente.idPago))
  }

  const cancelarIntento = () => {
    if (!detallePendiente || mutacionCancelar.isPending) return
    setErrorCancelacion(null)
    mutacionCancelar.mutate(detallePendiente.idPago)
  }

  const volverAlFormulario = (otroMetodo: boolean) => {
    enviandoRef.current = false
    mutacion.reset()
    setPagoPendienteId(null)
    if (otroMetodo) setMetodo((m) => (m === 'tarjeta' ? 'pse' : 'tarjeta'))
  }

  const bloqueoPagoActivo = Boolean(detallePendiente) || mutacionCancelar.isPending

  const enviarPago = (solicitud: PagoSolicitud) => {
    if (enviandoRef.current || mutacion.isPending || bloqueoPagoActivo || vista !== 'formulario' || vencida) return
    enviandoRef.current = true
    mutacion.mutate(solicitud)
  }

  const base = { reservaId: reserva.id, pasajeros }

  return (
    <Contenedor className="py-7">
      {!detallePendiente && vista !== 'pendiente' && (
        <EnlaceVolver a={`/compra/${viaje.id}`}>Volver a pasajeros</EnlaceVolver>
      )}
      <div className="mt-4 grid items-start gap-7 lg:grid-cols-[1fr_322px]">
        <section className="rounded-tarjeta border border-borde bg-white p-7" aria-labelledby="titulo-pago">
          <h1 id="titulo-pago" className={`text-[28px] font-bold ${vista === 'formulario' ? '' : 'sr-only'}`}>
            3. ¿Cómo quieres pagar?
          </h1>

          {vista === 'pendiente' && <PagoPendiente />}
          {vista === 'rechazado' && (
            <PagoRechazado
              mensaje={pago?.mensaje}
              segundos={segundos}
              onReintentar={() => volverAlFormulario(false)}
              onOtroMetodo={() => volverAlFormulario(true)}
            />
          )}

          {/* Los formularios se ocultan (no se desmontan) para conservar lo escrito al reintentar. */}
          <div hidden={vista !== 'formulario'}>
            <div className="mt-5">
              <SelectorMetodoPago metodo={metodo} onCambiar={setMetodo} />
            </div>
            {errorPago && errorPago.codigo !== 'RESERVA_EXPIRADA' && errorPago.codigo !== 'PAGO_PENDIENTE' ? (
              <Aviso className="mt-5" titulo="No pudimos enviar el pago">
                <p>{errorPago.mensaje}</p>
              </Aviso>
            ) : (
              detallePendiente && (
                <Aviso
                  className="mt-5"
                  tono="advertencia"
                  titulo="Tienes un pago en proceso para esta reserva"
                >
                  <p>
                    {errorPago?.codigo === 'PAGO_PENDIENTE'
                      ? errorPago.mensaje
                      : 'Tienes un pago en proceso para esta reserva. Puedes retomarlo o cancelar el intento si aún no has pagado.'}
                  </p>
                  {errorCancelacion && <p className="mt-1 font-semibold text-rojo">{errorCancelacion}</p>}
                  <div className="mt-3 flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap">
                    <Boton
                      tamano="sm"
                      multilinea
                      className="w-full sm:w-auto"
                      onClick={retomarPago}
                      disabled={mutacionCancelar.isPending}
                    >
                      Retomar pago
                    </Boton>
                    <Boton
                      variante="secundario"
                      tamano="sm"
                      multilinea
                      className="w-full sm:w-auto"
                      cargando={mutacionCancelar.isPending}
                      onClick={cancelarIntento}
                    >
                      Cancelar intento y cambiar sillas
                    </Boton>
                  </div>
                </Aviso>
              )
            )}
            <div className="mt-6" hidden={metodo !== 'tarjeta'}>
              <FormularioTarjeta
                onPagar={(t) =>
                  enviarPago({ ...base, metodo: 'tarjeta', tarjeta: { ...t, numero: t.numero.replace(/\D/g, '') } })
                }
              />
            </div>
            <div className="mt-6" hidden={metodo !== 'pse'}>
              <FormularioPse
                onPagar={(p) => enviarPago(p ? { ...base, metodo: 'pse', pse: p } : { ...base, metodo: 'pse' })}
              />
            </div>
            <p className="mt-6 flex items-center gap-2 border-t border-borde pt-5 text-sm text-gris">
              <Icono nombre="candado" tamano={18} className="shrink-0 text-verde" />
              El pago lo valida una pasarela segura externa. No guardamos tus datos de pago.
            </p>
          </div>
        </section>

        <PanelResumenPago
          viaje={viaje}
          pasajeros={pasajeros}
          segundos={segundos}
          idFormulario={metodo === 'tarjeta' ? ID_FORM_TARJETA : ID_FORM_PSE}
          pagando={mutacion.isPending}
          deshabilitado={vista !== 'formulario' || vencida || bloqueoPagoActivo}
        />
      </div>

      <ModalReservaExpirada
        abierto={vencida}
        sillas={reserva.sillas}
        onElegirDeNuevo={() => {
          limpiarContextoPagoPendiente()
          limpiar()
          navigate(`/compra/${viaje.id}`, { replace: true })
        }}
      />
    </Contenedor>
  )
}
