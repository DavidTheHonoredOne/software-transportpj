import type { PorcentajeReembolso } from '@/types'

const opciones: { porcentaje: PorcentajeReembolso; detalle: string }[] = [
  { porcentaje: 90, detalle: 'Más de 24 h' },
  { porcentaje: 50, detalle: 'Entre 24 h y 2 h' },
  { porcentaje: 0, detalle: 'Menos de 2 h' },
]

/** Las tres franjas de la regla de reembolso, con la que aplica resaltada. */
export function OpcionesReembolso({ actual }: { actual: PorcentajeReembolso }) {
  return (
    <ul className="grid grid-cols-3 gap-2" aria-label="Reembolso según la anticipación">
      {opciones.map(({ porcentaje, detalle }) => {
        const aplica = porcentaje === actual
        return (
          <li
            key={porcentaje}
            aria-current={aplica ? 'true' : undefined}
            className={`rounded-campo px-2 py-2.5 text-center ${aplica ? 'bg-azul text-white' : 'bg-[#f2f4f7] text-gris'}`}
          >
            <span className={`block text-lg font-extrabold ${aplica ? '' : 'text-etiqueta'}`}>{porcentaje} %</span>
            <span className="block text-xs">{detalle}</span>
          </li>
        )
      })}
    </ul>
  )
}
