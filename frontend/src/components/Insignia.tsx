import type { ReactNode } from 'react'

export type TonoInsignia = 'verde' | 'azul' | 'naranja' | 'gris' | 'rojo'

const tonos: Record<TonoInsignia, string> = {
  verde: 'bg-verde-claro text-verde',
  azul: 'bg-azul-claro text-azul',
  naranja: 'bg-naranja-claro text-[#c4320a]',
  gris: 'bg-[#f2f4f7] text-gris',
  rojo: 'bg-rojo-claro text-rojo',
}

interface InsigniaProps {
  tono?: TonoInsignia
  children: ReactNode
  className?: string
}

/** Pastilla de estado: "Activo", "28 sillas libres", "PASO 1"… */
export function Insignia({ tono = 'gris', children, className = '' }: InsigniaProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${tonos[tono]} ${className}`}
    >
      {children}
    </span>
  )
}
