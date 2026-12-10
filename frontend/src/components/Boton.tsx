import type { ButtonHTMLAttributes } from 'react'
import { clasesBoton, type TamanoBoton, type VarianteBoton } from './estilosBoton'
import { Spinner } from './Spinner'

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBoton
  tamano?: TamanoBoton
  anchoCompleto?: boolean
  multilinea?: boolean
  cargando?: boolean
}

export function Boton({
  variante = 'primario',
  tamano = 'md',
  anchoCompleto = false,
  multilinea = false,
  cargando = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...props
}: BotonProps) {
  return (
    <button
      type={type}
      className={clasesBoton(variante, tamano, anchoCompleto, className, multilinea)}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      {...props}
    >
      {cargando && <Spinner tamano={18} />}
      {children}
    </button>
  )
}
