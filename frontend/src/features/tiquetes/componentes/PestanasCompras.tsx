import type { FiltroCompras } from '@/types'
import { filtrosCompras } from '../filtros'

interface PestanasComprasProps {
  activo: FiltroCompras
  onCambiar: (filtro: FiltroCompras) => void
}

/** Control segmentado Próximos / Pasados / Cancelados. */
export function PestanasCompras({ activo, onCambiar }: PestanasComprasProps) {
  return (
    <div role="tablist" aria-label="Filtrar compras" className="inline-flex rounded-campo bg-[#f2f4f7] p-1">
      {filtrosCompras.map((f) => {
        const seleccionado = f.valor === activo
        return (
          <button
            key={f.valor}
            type="button"
            role="tab"
            aria-selected={seleccionado}
            onClick={() => onCambiar(f.valor)}
            className={`rounded-[9px] px-4 py-2 text-sm font-semibold transition-colors ${
              seleccionado ? 'bg-white text-oscuro shadow-sm' : 'text-gris hover:text-oscuro'
            }`}
          >
            {f.etiqueta}
          </button>
        )
      })}
    </div>
  )
}
