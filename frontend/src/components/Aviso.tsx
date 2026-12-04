import type { ReactNode } from 'react'
import { Icono } from './Icono'

type TonoAviso = 'error' | 'advertencia' | 'exito' | 'info'

const tonos: Record<TonoAviso, string> = {
  error: 'border-[#fecdca] bg-rojo-claro text-rojo',
  advertencia: 'border-[#fdba8c] bg-naranja-claro text-[#b93815]',
  exito: 'border-[#abefc6] bg-verde-claro text-verde',
  info: 'border-[#c7d7fe] bg-azul-claro text-azul',
}

interface AvisoProps {
  tono?: TonoAviso
  titulo?: ReactNode
  children?: ReactNode
  className?: string
}

/** Mensaje en línea (error de formulario, silla ocupada, cruce de horario…). */
export function Aviso({ tono = 'error', titulo, children, className = '' }: AvisoProps) {
  return (
    <div role={tono === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-campo border p-4 ${tonos[tono]} ${className}`}>
      <Icono nombre={tono === 'exito' ? 'check' : 'alerta'} className="mt-0.5 shrink-0" />
      <div className="text-sm leading-relaxed">
        {titulo && <p className="font-bold">{titulo}</p>}
        {children && <div className={titulo ? 'mt-0.5' : ''}>{children}</div>}
      </div>
    </div>
  )
}
