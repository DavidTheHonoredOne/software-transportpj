import type { HTMLAttributes } from 'react'

interface TarjetaProps extends HTMLAttributes<HTMLDivElement> {
  resaltada?: boolean
}

/** Superficie blanca con borde y radio de 20 px. */
export function Tarjeta({ resaltada = false, className = '', ...props }: TarjetaProps) {
  return (
    <div
      className={`rounded-tarjeta border bg-white transition-[box-shadow,border-color] duration-200 ${resaltada ? 'border-2 border-azul' : 'border-borde'} ${className}`}
      {...props}
    />
  )
}
