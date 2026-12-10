import type { PestanaMisTiquetes } from '@/types'
import { pestanasMisTiquetes } from '../filtros'

interface PestanasComprasProps {
  activo: PestanaMisTiquetes
  cantidadPendientes?: number
  onCambiar: (filtro: PestanaMisTiquetes) => void
}

/** Control segmentado Próximos / Pagos pendientes / Pasados / Cancelados. */
export function PestanasCompras({ activo, cantidadPendientes = 0, onCambiar }: PestanasComprasProps) {
  return (
    <div role="tablist" aria-label="Filtrar compras" className="inline-flex flex-wrap rounded-campo bg-[#f2f4f7] p-1">
      {pestanasMisTiquetes.map((f) => {
        const seleccionado = f.valor === activo
        const mostrarBadge = f.valor === 'pendientes' && cantidadPendientes > 0
        return (
          <button
            key={f.valor}
            type="button"
            role="tab"
            aria-selected={seleccionado}
            onClick={() => onCambiar(f.valor)}
            className={`inline-flex items-center gap-1.5 rounded-[9px] px-4 py-2 text-sm font-semibold transition-colors ${
              seleccionado ? 'bg-white text-oscuro shadow-sm' : 'text-gris hover:text-oscuro'
            }`}
          >
            <span>{f.etiqueta}</span>
            {mostrarBadge && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-naranja px-1.5 py-0.5 text-xs leading-none font-bold text-oscuro">
                {cantidadPendientes}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
