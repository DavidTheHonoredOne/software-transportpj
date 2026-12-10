import type { ReactNode } from 'react'

interface TarjetaEstadoProps {
  /** Ilustración o ícono superior */
  ilustracion?: ReactNode
  titulo: string
  children?: ReactNode
  acciones?: ReactNode
  className?: string
}

/** Bloque centrado para estados vacíos, de error o de espera. */
export function TarjetaEstado({ ilustracion, titulo, children, acciones, className = '' }: TarjetaEstadoProps) {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      {ilustracion && <div className="mb-5">{ilustracion}</div>}
      <h2 className="text-[22px] font-bold text-oscuro">{titulo}</h2>
      {children && <div className="mt-3 max-w-md text-[15px] leading-relaxed text-gris">{children}</div>}
      {acciones && <div className="mt-6 flex w-full max-w-sm flex-col gap-3">{acciones}</div>}
    </div>
  )
}
