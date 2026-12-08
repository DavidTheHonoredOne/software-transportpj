import { Icono } from '@/components/Icono'

interface AvisoOcupadoProps {
  /** "El bus N.º 131 está ocupado de 2:30 p. m. a 4:45 p. m." */
  texto: string
  /** Primer libre a esa hora; si no hay, no se ofrece el botón. */
  alternativa: { id: string; texto: string } | null
  sinAlternativa: string
  onUsar: (id: string) => void
}

/** Aviso bajo el selector cuando el bus o conductor elegido queda ocupado tras cambiar la fecha o la hora. */
export function AvisoOcupado({ texto, alternativa, sinAlternativa, onUsar }: AvisoOcupadoProps) {
  return (
    <div className="aparecer -mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-campo bg-[#fffaeb] px-3.5 py-2.5 text-sm text-[#93370d]">
      <Icono nombre="alerta" tamano={16} className="shrink-0" />
      <span className="min-w-0 flex-1">
        {texto} {!alternativa && <span className="font-semibold">{sinAlternativa}</span>}
      </span>
      {alternativa && (
        <button
          type="button"
          onClick={() => onUsar(alternativa.id)}
          className="rounded-full bg-white px-3 py-1 text-xs font-bold text-azul ring-1 ring-[#b2ccff] transition-colors duration-150 hover:bg-azul-claro motion-reduce:transition-none"
        >
          Usar {alternativa.texto}
        </button>
      )}
    </div>
  )
}
