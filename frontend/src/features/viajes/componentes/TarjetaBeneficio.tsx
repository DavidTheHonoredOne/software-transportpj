import type { ReactNode } from 'react'

interface TarjetaBeneficioProps {
  icono: ReactNode
  titulo: string
  texto: string
  tono: 'azul' | 'naranja'
}

/** Tarjeta blanca con el ícono en una pastilla de color. */
export function TarjetaBeneficio({ icono, titulo, texto, tono }: TarjetaBeneficioProps) {
  const pastilla = tono === 'azul' ? 'bg-azul-claro text-azul' : 'bg-naranja-claro text-[#c4320a]'
  return (
    <div className="rounded-tarjeta border border-borde bg-white p-5 transition-shadow duration-200 hover:shadow-flotante">
      <span className={`flex size-9 items-center justify-center rounded-campo ${pastilla}`}>{icono}</span>
      <p className="mt-4 text-base font-bold text-oscuro">{titulo}</p>
      <p className="mt-1.5 text-sm text-gris">{texto}</p>
    </div>
  )
}
