import { Link, type LinkProps } from 'react-router'
import { clasesBoton, type TamanoBoton, type VarianteBoton } from './estilosBoton'

interface BotonEnlaceProps extends LinkProps {
  variante?: VarianteBoton
  tamano?: TamanoBoton
  anchoCompleto?: boolean
}

/** Enlace de navegación con apariencia de botón. */
export function BotonEnlace({
  variante = 'primario',
  tamano = 'md',
  anchoCompleto = false,
  className = '',
  ...props
}: BotonEnlaceProps) {
  return <Link className={clasesBoton(variante, tamano, anchoCompleto, className)} {...props} />
}
