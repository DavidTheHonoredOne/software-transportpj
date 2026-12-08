import { Aviso } from '@/components/Aviso'
import { Insignia } from '@/components/Insignia'
import { formatearHora } from '@/lib/fechas'
import type { DetallesCruce } from '@/types'

interface AvisoCruceProps {
  tipo: 'bus' | 'conductor'
  mensaje: string
  detalles: DetallesCruce
  onElegir: (id: string) => void
}

/**
 * Respuesta 409 CRUCE_BUS / CRUCE_CONDUCTOR del backend (p. ej. otro admin programó al mismo
 * tiempo): muestra el viaje en conflicto y los buses o conductores libres que devolvió.
 */
export function AvisoCruce({ tipo, mensaje, detalles, onElegir }: AvisoCruceProps) {
  const libres =
    tipo === 'bus'
      ? detalles.busesLibres.map((b) => ({ id: b.id, texto: `N.º ${b.numero}` }))
      : detalles.conductoresLibres.map((c) => ({ id: c.id, texto: c.nombre }))
  const { conflicto } = detalles
  return (
    <div className="flex flex-col gap-2.5">
      <Aviso tono="error" titulo={tipo === 'bus' ? 'Cruce de horario en el bus' : 'Cruce de horario en el conductor'}>
        <p>{mensaje}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-2">
          <Insignia tono="rojo">En conflicto</Insignia>
          <span>
            Viaje de{' '}
            <strong>
              {formatearHora(conflicto.salida)} a {formatearHora(conflicto.llegada)}
            </strong>
            . Elige otra hora u otro {tipo}.
          </span>
        </p>
      </Aviso>
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gris">
        <span>Libres a esa hora:</span>
        {libres.length === 0 ? (
          <span>Ninguno disponible</span>
        ) : (
          libres.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => onElegir(l.id)}
              className="rounded-full bg-verde-claro px-3 py-1 font-bold text-verde transition-colors duration-200 hover:bg-[#d1fadf]"
            >
              {l.texto}
            </button>
          ))
        )}
      </div>
    </div>
  )
}
