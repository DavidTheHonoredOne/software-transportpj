import { BotonEnlace } from '@/components/BotonEnlace'
import { Icono } from '@/components/Icono'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import type { PestanaMisTiquetes } from '@/types'

const textos: Record<PestanaMisTiquetes, { titulo: string; detalle: string }> = {
  proximos: { titulo: 'No tienes viajes próximos', detalle: 'Cuando compres un tiquete lo verás aquí con su código QR.' },
  pendientes: {
    titulo: 'No tienes pagos pendientes',
    detalle: 'Si dejas un pago en proceso, desde aquí podrás retomarlo o cancelarlo para liberar tus sillas.',
  },
  pasados: { titulo: 'Aún no has viajado con nosotros', detalle: 'Aquí quedan los viajes que ya hiciste.' },
  cancelados: { titulo: 'No tienes compras canceladas', detalle: 'Si cancelas una compra, aquí verás cuánto te devolvimos.' },
}

export function SinCompras({ filtro }: { filtro: PestanaMisTiquetes }) {
  const { titulo, detalle } = textos[filtro]
  return (
    <div className="rounded-tarjeta border border-borde bg-white px-6 py-12">
      <TarjetaEstado
        titulo={titulo}
        ilustracion={
          <span className="flex size-16 items-center justify-center rounded-full bg-azul-claro text-azul">
            <Icono nombre="bus" tamano={30} />
          </span>
        }
        acciones={filtro === 'proximos' ? <BotonEnlace to="/">Buscar viajes</BotonEnlace> : undefined}
      >
        {detalle}
      </TarjetaEstado>
    </div>
  )
}
