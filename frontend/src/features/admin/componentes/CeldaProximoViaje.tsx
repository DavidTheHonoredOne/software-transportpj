import type { ProximoViaje } from '@/types'
import { formatearCuando, textoProximoViaje } from '../utilidades'

interface CeldaProximoViajeProps {
  proximo: ProximoViaje | null | undefined
  /** Qué mostrar si el backend aún no envía `proximoViaje` (Admin v2). */
  sinDato?: string
}

/** `undefined`: el backend aún no envía el dato. `null`: no tiene viajes programados. */
export function CeldaProximoViaje({ proximo, sinDato = '—' }: CeldaProximoViajeProps) {
  if (proximo === undefined) return <span className="text-sm text-gris">{sinDato}</span>
  if (proximo === null) return <span className="text-sm text-gris-claro">Sin viajes programados</span>
  return (
    <div>
      <p className="text-sm font-bold text-oscuro">{formatearCuando(proximo.salida)}</p>
      <p className="text-xs text-gris">{textoProximoViaje(proximo)}</p>
    </div>
  )
}
