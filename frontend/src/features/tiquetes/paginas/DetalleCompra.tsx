import { useState } from 'react'
import { useParams } from 'react-router'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { BotonEnlace } from '@/components/BotonEnlace'
import { CargandoPagina } from '@/components/CargandoPagina'
import { EnlaceVolver } from '@/components/EnlaceVolver'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { TiqueteViaje } from '@/features/compra/componentes/TiqueteViaje'
import { useAhora } from '@/features/compra/hooks/useAhora'
import { dayjs } from '@/lib/fechas'
import { formatearPrecio } from '@/lib/formato'
import type { Compra } from '@/types'
import { ModalCancelar } from '../componentes/ModalCancelar'
import { PanelCompra } from '../componentes/PanelCompra'
import { ResumenCompra } from '../componentes/ResumenCompra'
import { useCompra } from '../hooks/useTiquetes'

export function DetalleCompra() {
  const { compraId = '' } = useParams()
  const compra = useCompra(compraId)
  const ahora = useAhora()
  const [modalAbierto, setModalAbierto] = useState(false)
  const [recienCancelada, setRecienCancelada] = useState<Compra | null>(null)

  if (compra.isPending) return <CargandoPagina texto="Cargando tu compra…" />
  if (compra.isError) {
    return (
      <div className="px-6 py-24">
        <TarjetaEstado
          titulo="No pudimos mostrar la compra"
          acciones={<BotonEnlace to="/mis-tiquetes">Volver a mis tiquetes</BotonEnlace>}
        >
          {leerErrorApi(compra.error).mensaje}
        </TarjetaEstado>
      </div>
    )
  }

  const { data } = compra
  const cancelable = data.estado === 'activa' && dayjs(data.viaje.salida).unix() > ahora

  return (
    <div className="mx-auto w-full max-w-[1000px] px-6 py-9">
      <div className="no-imprimir">
        <EnlaceVolver a="/mis-tiquetes">Mis tiquetes</EnlaceVolver>

        {recienCancelada && (
          <Aviso tono="exito" className="mt-5" titulo="Cancelamos tu compra">
            {recienCancelada.reembolso && recienCancelada.reembolso.valor > 0
              ? `Te devolvemos ${formatearPrecio(recienCancelada.reembolso.valor)} al mismo medio de pago.`
              : 'La cancelación no tuvo reembolso.'}
          </Aviso>
        )}

        <div className="mt-5 grid items-start gap-6 md:grid-cols-[1fr_300px]">
          <ResumenCompra compra={data} ahora={ahora} />
          <PanelCompra
            compra={data}
            cancelable={cancelable}
            onDescargar={() => window.print()}
            onCancelar={() => setModalAbierto(true)}
          />
        </div>
      </div>

      {/* Solo al imprimir / guardar como PDF: los tiquetes con su QR. */}
      <div className="hidden flex-col gap-7 print:flex">
        {data.tiquetes.map((t, i) => (
          <TiqueteViaje key={t.id} tiquete={t} viaje={data.viaje} numero={i + 1} total={data.tiquetes.length} />
        ))}
      </div>

      <ModalCancelar
        compra={data}
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        onCancelada={(c) => {
          setModalAbierto(false)
          setRecienCancelada(c)
        }}
      />
    </div>
  )
}
