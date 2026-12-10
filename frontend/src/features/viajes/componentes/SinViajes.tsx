import { Boton } from '@/components/Boton'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { dayjs } from '@/lib/fechas'
import type { BusquedaViajes } from '@/types'
import { useDisponibilidad } from '../hooks/useConsultas'
import { IlustracionSinViajes } from './IlustracionSinViajes'

const DIAS_A_REVISAR = 14

interface SinViajesProps {
  busqueda: BusquedaViajes
  onVerFecha: (fecha: string) => void
}

/** Flujo alterno: no hay viajes ese día → sugerir la siguiente fecha con viajes. */
export function SinViajes({ busqueda, onVerFecha }: SinViajesProps) {
  const desde = dayjs(busqueda.fecha).add(1, 'day').format('YYYY-MM-DD')
  const disponibilidad = useDisponibilidad(busqueda, desde, DIAS_A_REVISAR)
  const sugerida = disponibilidad.data?.find((d) => d.conSillas > 0)
  const dia = sugerida ? dayjs(sugerida.fecha) : null
  const nombreDia = dia ? `el ${dia.format('dddd D')}` : ''

  return (
    <div className="rounded-tarjeta border border-borde bg-white px-6 py-14">
      <TarjetaEstado
        ilustracion={<IlustracionSinViajes />}
        titulo="No hay viajes ese día"
        acciones={
          sugerida && (
            <Boton variante="secundario" onClick={() => onVerFecha(sugerida.fecha)}>
              Ver {nombreDia}
            </Boton>
          )
        }
      >
        {disponibilidad.isPending && 'Buscando otras fechas…'}
        {sugerida &&
          `Prueba con otra fecha. ${nombreDia.charAt(0).toUpperCase()}${nombreDia.slice(1)} hay ${sugerida.conSillas} ${
            sugerida.conSillas === 1 ? 'viaje' : 'viajes'
          }.`}
        {disponibilidad.isSuccess &&
          !sugerida &&
          `Esta ruta no tiene viajes con sillas libres en los próximos ${DIAS_A_REVISAR} días.`}
      </TarjetaEstado>
    </div>
  )
}
