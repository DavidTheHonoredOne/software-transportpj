import { Icono, type NombreIcono } from '@/components/Icono'

interface OpcionMetodoPagoProps {
  icono: NombreIcono
  titulo: string
  detalle: string
  activa: boolean
  onElegir: () => void
}

export function OpcionMetodoPago({ icono, titulo, detalle, activa, onElegir }: OpcionMetodoPagoProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activa}
      aria-label={`${titulo}: ${detalle}`}
      onClick={onElegir}
      className={`flex items-center gap-4 rounded-[14px] border bg-white px-5 py-4 text-left transition-shadow ${
        activa ? 'border-2 border-azul shadow-[0_0_0_4px_#eff4ff]' : 'border-borde hover:border-[#98a2b3]'
      }`}
    >
      <Icono nombre={icono} tamano={26} className="shrink-0 text-azul" />
      <span>
        <span className="block text-[17px] font-bold text-oscuro">{titulo}</span>
        <span className="block text-sm text-gris">{detalle}</span>
      </span>
    </button>
  )
}
