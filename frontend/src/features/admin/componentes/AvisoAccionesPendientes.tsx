import { Icono } from '@/components/Icono'
import { NOMBRE_ACCION, useAccionesNoDisponibles, type AccionV2 } from '../hooks/useDisponiblePronto'

interface AvisoAccionesPendientesProps {
  /** Acciones de esta pantalla que pueden faltar en el servidor */
  acciones: AccionV2[]
}

/**
 * Aviso discreto (una sola vez, arriba de la tabla) con las acciones que el servidor aún no tiene.
 * Ej.: "Cancelar viajes estará disponible cuando el servidor lo habilite."
 */
export function AvisoAccionesPendientes({ acciones }: AvisoAccionesPendientesProps) {
  const noDisponibles = useAccionesNoDisponibles()
  const faltan = acciones.filter((a) => noDisponibles.has(a)).map((a, i) => {
    const nombre = NOMBRE_ACCION[a]
    return i === 0 ? nombre : nombre.charAt(0).toLowerCase() + nombre.slice(1)
  })

  return (
    <div role="status" aria-live="polite">
      {faltan.length > 0 && (
        <p className="aparecer mt-5 flex items-start gap-2 rounded-campo border border-borde bg-fondo px-4 py-2.5 text-[13px] text-gris">
          <Icono nombre="reloj" tamano={16} className="mt-px shrink-0 text-gris-claro" />
          <span>
            {faltan.length === 1
              ? `${faltan[0]} estará disponible cuando el servidor lo habilite.`
              : `${faltan.slice(0, -1).join(', ')} y ${faltan[faltan.length - 1]} estarán disponibles cuando el servidor los habilite.`}
          </span>
        </p>
      )}
    </div>
  )
}
