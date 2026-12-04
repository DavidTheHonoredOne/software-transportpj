import { Link } from 'react-router'
import { hoyIso } from '@/lib/fechas'
import type { Ruta } from '@/types'
import { urlResultados } from '../hooks/useBusquedaUrl'
import { LineaTrayecto } from './LineaTrayecto'

export function TarjetaRutaFrecuente({ ruta }: { ruta: Ruta }) {
  return (
    <Link
      to={urlResultados({ origen: ruta.origen, destino: ruta.destino, fecha: hoyIso() })}
      className="group rounded-tarjeta border border-borde bg-white p-5 transition-shadow hover:shadow-flotante"
    >
      <LineaTrayecto grosor="gruesa" />
      <p className="mt-4 text-lg font-bold text-oscuro group-hover:text-azul">
        {ruta.origen} → {ruta.destino}
      </p>
      <p className="mt-0.5 text-sm text-gris">Ver horarios de hoy</p>
    </Link>
  )
}
