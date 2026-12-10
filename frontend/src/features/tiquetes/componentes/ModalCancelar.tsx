import { useRef } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Modal } from '@/components/Modal'
import { Spinner } from '@/components/Spinner'
import { emitirToast } from '@/lib/toasts'
import type { Compra } from '@/types'
import { formatearAnticipacion } from '../anticipacion'
import { useCancelarCompra, useCotizacionReembolso } from '../hooks/useTiquetes'
import { OpcionesReembolso } from './OpcionesReembolso'
import { ResumenReembolso } from './ResumenReembolso'

interface ModalCancelarProps {
  compra: Compra
  abierto: boolean
  onCerrar: () => void
  onCancelada: (compra: Compra) => void
}

/** Regla 4: muestra el valor a devolver ANTES de confirmar la cancelación. */
export function ModalCancelar({ compra, abierto, onCerrar, onCancelada }: ModalCancelarProps) {
  const cotizacion = useCotizacionReembolso(compra.id, abierto)
  const cancelar = useCancelarCompra(compra.id)
  const cancelandoRef = useRef(false)
  const varios = compra.tiquetes.length > 1

  const cerrar = () => {
    cancelandoRef.current = false
    cancelar.reset()
    onCerrar()
  }

  const confirmar = () => {
    if (cancelandoRef.current || cancelar.isPending || !cotizacion.isSuccess) return
    cancelandoRef.current = true
    cancelar.mutate(undefined, {
      onSuccess: (cancelada) => {
        cancelar.reset()
        emitirToast('Tiquete cancelado.')
        onCancelada(cancelada)
      },
      onSettled: () => {
        cancelandoRef.current = false
      },
    })
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={cerrar}
      titulo={varios ? '¿Cancelar estos tiquetes?' : '¿Cancelar este tiquete?'}
      bloqueado={cancelar.isPending}
    >
      {cotizacion.isPending && (
        <div className="flex items-center gap-3 py-8 text-gris">
          <Spinner /> Calculando tu reembolso…
        </div>
      )}

      {cotizacion.isError && (
        <Aviso className="mt-4" titulo="No se puede cancelar">
          {leerErrorApi(cotizacion.error).mensaje}
        </Aviso>
      )}

      {cotizacion.isSuccess && (
        <>
          <p className="mt-1 text-sm text-gris">
            Faltan <b className="text-oscuro">{formatearAnticipacion(cotizacion.data.minutosParaSalida)}</b> para la salida.
          </p>
          <div className="mt-5 flex flex-col gap-3">
            <OpcionesReembolso actual={cotizacion.data.porcentaje} />
            <ResumenReembolso cotizacion={cotizacion.data} />
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-gris">
            {cotizacion.data.valor > 0
              ? 'El dinero vuelve al mismo medio de pago. '
              : 'Faltan menos de 2 horas: la cancelación no tiene reembolso. '}
            {varios
              ? 'Se cancelan todos los tiquetes de esta compra y sus sillas quedan libres para otros viajeros.'
              : 'La silla queda libre para otros viajeros.'}
          </p>
        </>
      )}

      {cancelar.isError && (
        <Aviso className="mt-4" titulo="No pudimos cancelar">
          {leerErrorApi(cancelar.error).mensaje}
        </Aviso>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Boton variante="secundario" onClick={cerrar} disabled={cancelar.isPending}>
          {cotizacion.isError ? 'Cerrar' : varios ? 'Mantener tiquetes' : 'Mantener tiquete'}
        </Boton>
        {!cotizacion.isError && (
          <Boton variante="peligro" onClick={confirmar} disabled={!cotizacion.isSuccess} cargando={cancelar.isPending}>
            Sí, cancelar
          </Boton>
        )}
      </div>
    </Modal>
  )
}
