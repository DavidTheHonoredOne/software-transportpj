import type { MetodoPago } from '@/types'
import { OpcionMetodoPago } from './OpcionMetodoPago'

interface SelectorMetodoPagoProps {
  metodo: MetodoPago
  onCambiar: (metodo: MetodoPago) => void
}

export function SelectorMetodoPago({ metodo, onCambiar }: SelectorMetodoPagoProps) {
  return (
    <div role="radiogroup" aria-label="Método de pago" className="grid gap-4 sm:grid-cols-2">
      <OpcionMetodoPago
        icono="tarjeta"
        titulo="Tarjeta"
        detalle="Crédito o débito"
        activa={metodo === 'tarjeta'}
        onElegir={() => onCambiar('tarjeta')}
      />
      <OpcionMetodoPago
        icono="banco"
        titulo="PSE"
        detalle="Débito desde tu banco"
        activa={metodo === 'pse'}
        onElegir={() => onCambiar('pse')}
      />
    </div>
  )
}
