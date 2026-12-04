import type { Ref, SelectHTMLAttributes } from 'react'
import { clasesCampo } from './estilosCampo'

interface SelectorProps extends SelectHTMLAttributes<HTMLSelectElement> {
  conError?: boolean
  ref?: Ref<HTMLSelectElement>
}

export function Selector({ conError = false, className = '', id, children, ...props }: SelectorProps) {
  return (
    <select
      id={id}
      className={clasesCampo(conError, `cursor-pointer pr-10 font-semibold ${className}`)}
      aria-invalid={conError || undefined}
      aria-describedby={conError && id ? `${id}-error` : undefined}
      {...props}
    >
      {children}
    </select>
  )
}
