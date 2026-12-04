import type { ReactNode } from 'react'

interface LineaTrayectoProps {
  /** Texto sobre la línea, p. ej. "2 h 15 min" */
  arriba?: ReactNode
  /** Texto bajo la línea o pastilla centrada, p. ej. "Bus N.º 214" */
  abajo?: ReactNode
  centro?: ReactNode
  apagada?: boolean
  grosor?: 'fina' | 'gruesa'
  className?: string
}

/** Línea origen (círculo azul) → destino (círculo naranja). */
export function LineaTrayecto({
  arriba,
  abajo,
  centro,
  apagada = false,
  grosor = 'fina',
  className = '',
}: LineaTrayectoProps) {
  const color = apagada ? 'border-[#98a2b3]' : 'border-azul'
  const colorFin = apagada ? 'border-[#fdba8c]' : 'border-naranja'
  const linea = grosor === 'gruesa' ? 'h-[3px] bg-azul' : `h-0.5 ${apagada ? 'bg-[#d0d5dd]' : 'bg-[#98a2b3]'}`
  const circulo = grosor === 'gruesa' ? 'size-4 border-[3px]' : 'size-3.5 border-2'

  return (
    <div className={`flex min-w-[92px] flex-1 flex-col items-stretch ${className}`} aria-hidden="true">
      {arriba && <span className="mb-1 text-center text-xs whitespace-nowrap text-gris">{arriba}</span>}
      <div className="relative flex items-center">
        <span className={`${circulo} shrink-0 rounded-full bg-white ${color}`} />
        <span className={`flex-1 ${linea}`} />
        <span className={`${circulo} shrink-0 rounded-full bg-white ${colorFin}`} />
        {centro && <span className="absolute inset-x-0 flex justify-center">{centro}</span>}
      </div>
      {abajo && <span className="mt-1 text-center text-xs whitespace-nowrap text-gris">{abajo}</span>}
    </div>
  )
}
