import type { HTMLAttributes } from 'react'

interface TarjetaProps extends HTMLAttributes<HTMLDivElement> {
  resaltada?: boolean
}

/** Superficie blanca con borde y radio de 20 px. */
export function Tarjeta({ resaltada = false, className = '', ...props }: TarjetaProps) {
  return (
    <div
      className={`rounded-tarjeta border bg-white ${resaltada ? 'border-2 border-azul' : 'border-borde'} ${className}`}
      {...props}
    />
  )
}
