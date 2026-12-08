import { Icono } from '@/components/Icono'

interface BuscadorProps {
  id: string
  texto: string
  valor: string
  onCambiar: (valor: string) => void
}

/** Campo de búsqueda con lupa para las tablas del admin. */
export function Buscador({ id, texto, valor, onCambiar }: BuscadorProps) {
  return (
    <div className="relative w-full max-w-[400px]">
      <Icono nombre="buscar" tamano={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-gris" />
      <input
        id={id}
        type="search"
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        placeholder={texto}
        aria-label={texto}
        className="h-11 w-full rounded-campo border border-borde bg-white pr-4 pl-10 text-[15px] text-oscuro transition-shadow placeholder:text-gris-claro focus:border-azul focus:ring-4 focus:ring-azul-claro focus:outline-none"
      />
    </div>
  )
}
