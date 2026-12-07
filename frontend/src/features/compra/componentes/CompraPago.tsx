import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { CLAVE_PAGO_PSE_PENDIENTE, compraApi } from '@/api/compra'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Contenedor } from '@/components/Contenedor'
import { EnlaceVolver } from '@/components/EnlaceVolver'
import { Icono } from '@/components/Icono'
import { useCompraStore } from '@/store/compraStore'
import type { MetodoPago, Pasajero, PagoSolicitud, Reserva, ViajeResumen } from '@/types'
import { useSegundosRestantes } from '../hooks/useSegundosRestantes'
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
  const limpiar = useCompraStore((s) => s.limpiar)
  const [metodo, setMetodo] = useState<MetodoPago>('tarjeta')
  const [pagoPendienteId, setPagoPendienteId] = useState<string | null>(null)
  const enviandoRef = useRef(false)
  const segundos = useSegundosRestantes(reserva.expiraEn) ?? 0

  const irAConfirmacion = (compraId: string) => navigate(`/compra/confirmacion/${compraId}`, { replace: true })

  const mutacion = useMutation({
    mutationFn: (solicitud: PagoSolicitud) => compraApi.pagar(solicitud),
    onSuccess: (pago) => {
      if (pago.estado === 'aprobado' && pago.compraId) irAConfirmacion(pago.compraId)
      if (pago.estado === 'pendiente') {
        if (pago.redirectUrl) {
          sessionStorage.setItem(
            CLAVE_PAGO_PSE_PENDIENTE,
            JSON.stringify({ pagoId: pago.id, viajeId: viaje.id }),
          )
          window.location.assign(pago.redirectUrl)
          return
        }
        setPagoPendienteId(pago.id)
      }
    },
    onSettled: () => {
      enviandoRef.current = false
    },
  })

  // PSE: consultar a la pasarela hasta que el pago deje de estar pendiente.
  const consulta = useQuery({
    queryKey: ['pagos', pagoPendienteId],
    queryFn: () => compraApi.obtenerPago(pagoPendienteId!),
    enabled: pagoPendienteId !== null,
    refetchInterval: (q) => (q.state.data?.estado === 'aprobado' || q.state.data?.estado === 'rechazado' ? false : 1500),
  })
  const pagoConsultado = consulta.data
  useEffect(() => {
    if (pagoConsultado?.estado === 'aprobado' && pagoConsultado.compraId) {
      navigate(`/compra/confirmacion/${pagoConsultado.compraId}`, { replace: true })
    }
  }, [pagoConsultado, navigate])

  const pago = pagoPendienteId ? (consulta.data ?? mutacion.data) : mutacion.data
  const errorPago = mutacion.error ? leerErrorApi(mutacion.error) : null
  const vista = pago?.estado === 'pendiente' ? 'pendiente' : pago?.estado === 'rechazado' ? 'rechazado' : 'formulario'
  const vencida =
    errorPago?.codigo === 'RESERVA_EXPIRADA' || (segundos === 0 && vista !== 'pendiente' && pago?.estado !== 'aprobado')

  const volverAlFormulario = (otroMetodo: boolean) => {
    enviandoRef.current = false
    mutacion.reset()
    setPagoPendienteId(null)
    if (otroMetodo) setMetodo((m) => (m === 'tarjeta' ? 'pse' : 'tarjeta'))
  }

  const enviarPago = (solicitud: PagoSolicitud) => {
    if (enviandoRef.current || mutacion.isPending || vista !== 'formulario' || vencida) return
    enviandoRef.current = true
    mutacion.mutate(solicitud)
  }

  const base = { reservaId: reserva.id, pasajeros }

  return (
    <Contenedor className="py-7">
      <EnlaceVolver a={`/compra/${viaje.id}`}>Volver a pasajeros</EnlaceVolver>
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
            {errorPago && errorPago.codigo !== 'RESERVA_EXPIRADA' && (
              <Aviso className="mt-5" titulo="No pudimos enviar el pago">
                {errorPago.mensaje}
              </Aviso>
            )}
            <div className="mt-6" hidden={metodo !== 'tarjeta'}>
              <FormularioTarjeta
                onPagar={(t) =>
                  enviarPago({ ...base, metodo: 'tarjeta', tarjeta: { ...t, numero: t.numero.replace(/\D/g, '') } })
                }
              />
            </div>
            <div className="mt-6" hidden={metodo !== 'pse'}>
              <FormularioPse onPagar={(p) => enviarPago({ ...base, metodo: 'pse', pse: p })} />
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
          deshabilitado={vista !== 'formulario' || vencida}
        />
      </div>

      <ModalReservaExpirada
        abierto={vencida}
        sillas={reserva.sillas}
        onElegirDeNuevo={() => {
          limpiar()
          navigate(`/compra/${viaje.id}`, { replace: true })
        }}
      />
    </Contenedor>
  )
}
