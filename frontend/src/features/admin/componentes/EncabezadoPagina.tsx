import type { ReactNode } from 'react'

interface EncabezadoPaginaProps {
  titulo: string
  descripcion?: string
  /** Migas o enlace de regreso sobre el título */
  arriba?: ReactNode
  accion?: ReactNode
}

/** Título de cada pantalla del panel admin con su acción principal a la derecha. */
export function EncabezadoPagina({ titulo, descripcion, arriba, accion }: EncabezadoPaginaProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {arriba && <div className="mb-1.5 text-sm text-gris">{arriba}</div>}
        <h1 className="text-[32px] leading-tight font-extrabold tracking-tight text-oscuro">{titulo}</h1>
        {descripcion && <p className="mt-1 text-[15px] text-gris">{descripcion}</p>}
      </div>
      {accion}
    </div>
  )
}
