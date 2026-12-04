import type { ReactNode } from 'react'
import { Insignia } from '@/components/Insignia'
import { Tarjeta } from '@/components/Tarjeta'

interface TarjetaPasoProps {
  numero: number
  activo: boolean
  children: ReactNode
  className?: string
}

/** Tarjeta "PASO n" de Recuperar contraseña. Los pasos inactivos se ven pero no se pueden usar. */
export function TarjetaPaso({ numero, activo, children, className = '' }: TarjetaPasoProps) {
  return (
    <Tarjeta
      resaltada={activo}
      aria-current={activo ? 'step' : undefined}
      className={`p-7 ${activo ? '' : 'p-[29px]'} ${className}`}
    >
      <Insignia tono={activo ? 'azul' : 'gris'} className={activo ? '!bg-azul !text-white' : ''}>
        PASO {numero}
      </Insignia>
      <fieldset disabled={!activo} className="mt-4 min-w-0">
        {children}
      </fieldset>
    </Tarjeta>
  )
}
