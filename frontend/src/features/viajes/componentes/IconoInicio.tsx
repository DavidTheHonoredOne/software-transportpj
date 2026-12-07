import type { SVGProps } from 'react'

/** Trazos extra (24×24) que solo usa la página de inicio. */
const trazos = {
  qr: 'M4 4h6v6H4V4ZM14 4h6v6h-6V4ZM4 14h6v6H4v-6ZM14 14h2v2h-2v-2ZM18 14h2M14 18v2M18 18h2v2M17 17h.01',
  celular: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM11 18h2',
  escudo: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3ZM9 12l2 2 4-4',
  mas: 'M12 6v12M6 12h12',
} as const

export type NombreIconoInicio = keyof typeof trazos

interface IconoInicioProps extends SVGProps<SVGSVGElement> {
  nombre: NombreIconoInicio
  tamano?: number
}

export function IconoInicio({ nombre, tamano = 20, ...props }: IconoInicioProps) {
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={trazos[nombre]} />
    </svg>
  )
}
