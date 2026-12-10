import type { HTMLAttributes } from 'react'

/** Ancho máximo del contenido (1166 px como en los mockups). */
export function Contenedor({ className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`mx-auto w-full max-w-[1214px] px-6 ${className}`} {...props} />
}
