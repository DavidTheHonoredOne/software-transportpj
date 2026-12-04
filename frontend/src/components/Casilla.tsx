import type { InputHTMLAttributes, ReactNode, Ref } from 'react'

interface CasillaProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  etiqueta: ReactNode
  ref?: Ref<HTMLInputElement>
}

/** Checkbox con etiqueta. */
export function Casilla({ etiqueta, className = '', ...props }: CasillaProps) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-3 text-[15px] text-gris ${className}`}>
      <input
        type="checkbox"
        className="size-5 shrink-0 cursor-pointer rounded-[5px] border-borde accent-azul"
        {...props}
      />
      <span>{etiqueta}</span>
    </label>
  )
}
