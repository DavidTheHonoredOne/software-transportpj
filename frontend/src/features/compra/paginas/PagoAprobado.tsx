import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router'
import { compraApi } from '@/api/compra'
import { leerErrorApi } from '@/api/client'
import { Boton } from '@/components/Boton'
import { BotonEnlace } from '@/components/BotonEnlace'
import { CargandoPagina } from '@/components/CargandoPagina'
import { Icono } from '@/components/Icono'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { emitirToastUnaVez } from '@/lib/toasts'
import { useCompraStore } from '@/store/compraStore'
import { EncabezadoAprobado } from '../componentes/EncabezadoAprobado'
import { TiqueteViaje } from '../componentes/TiqueteViaje'

export function PagoAprobado() {
  const { compraId = '' } = useParams()
  const queryClient = useQueryClient()
  const limpiar = useCompraStore((s) => s.limpiar)
  const compra = useQuery({ queryKey: ['compras', compraId], queryFn: () => compraApi.obtenerCompra(compraId) })

  // La compra terminó: ya no hay reserva en curso y refrescamos tiquetes/sillas libres.
  useEffect(() => {
    limpiar()
    void queryClient.invalidateQueries({ queryKey: ['compras', 'lista'] })
    void queryClient.invalidateQueries({ queryKey: ['viajes'] })
  }, [limpiar, queryClient])

  // Confirmación breve, una sola vez por compra (vale para tarjeta y para el retorno de PSE).
  useEffect(() => {
    if (compra.isSuccess) emitirToastUnaVez(`pago-${compraId}`, 'Listo, recibimos tu pago.')
  }, [compra.isSuccess, compraId])

  if (compra.isPending) return <CargandoPagina texto="Cargando tus tiquetes…" />
  if (compra.isError) {
    return (
      <div className="px-6 py-24">
        <TarjetaEstado titulo="No pudimos mostrar la compra" acciones={<BotonEnlace to="/mis-tiquetes">Ir a mis tiquetes</BotonEnlace>}>
          {leerErrorApi(compra.error).mensaje}
        </TarjetaEstado>
      </div>
    )
  }

  const { data } = compra
  return (
    <div className="mx-auto w-full max-w-[932px] px-6 py-9">
      <EncabezadoAprobado compraId={data.id} />
      <div className="mt-7 flex flex-col gap-7">
        {data.tiquetes.map((t, i) => (
          <TiqueteViaje key={t.id} tiquete={t} viaje={data.viaje} numero={i + 1} total={data.tiquetes.length} />
        ))}
      </div>
      <div className="no-imprimir mt-7 flex flex-wrap gap-3">
        <Boton onClick={() => window.print()}>
          <Icono nombre="descargar" tamano={18} />
          Descargar tiquetes (PDF)
        </Boton>
        <BotonEnlace to="/mis-tiquetes" variante="secundario">
          Ir a mis tiquetes
        </BotonEnlace>
      </div>
    </div>
  )
}
