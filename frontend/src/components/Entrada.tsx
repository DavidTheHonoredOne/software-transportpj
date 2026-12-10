import type { InputHTMLAttributes, Ref } from 'react'
import { clasesCampo } from './estilosCampo'

interface EntradaProps extends InputHTMLAttributes<HTMLInputElement> {
  conError?: boolean
  ref?: Ref<HTMLInputElement>
}

export function Entrada({ conError = false, className = '', id, ...props }: EntradaProps) {
  return (
    <input
      id={id}
      className={clasesCampo(conError, className)}
      aria-invalid={conError || undefined}
      aria-describedby={conError && id ? `${id}-error` : undefined}
      {...props}
    />
  )
}
