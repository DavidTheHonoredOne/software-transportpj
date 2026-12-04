import type { ReactNode } from 'react'

interface CampoProps {
  etiqueta: string
  htmlFor: string
  error?: string
  ayuda?: ReactNode
  /** Elemento a la derecha de la etiqueta, p. ej. "¿La olvidaste?" */
  accion?: ReactNode
  children: ReactNode
  className?: string
}

/** Envuelve un control con su etiqueta, ayuda y mensaje de error. */
export function Campo({ etiqueta, htmlFor, error, ayuda, accion, children, className = '' }: CampoProps) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className={`text-sm font-semibold ${error ? 'text-rojo' : 'text-etiqueta'}`}>
          {etiqueta}
        </label>
        {accion}
      </div>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1.5 text-[13px] font-medium text-rojo">
          {error}
        </p>
      ) : (
        ayuda && <div className="mt-1.5 text-[13px] text-gris">{ayuda}</div>
      )}
    </div>
  )
}
