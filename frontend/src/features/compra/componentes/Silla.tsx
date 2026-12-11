export type EstadoSilla = 'libre' | 'tuya' | 'ocupada' | 'perdida'

const estilos: Record<EstadoSilla, string> = {
  libre: 'border border-[#98a2b3] bg-white text-oscuro hover:border-azul hover:bg-azul-claro',
  tuya: 'border border-azul bg-azul text-white ring-4 ring-azul/25',
  ocupada: 'border border-transparent bg-[#d0d5dd] text-gris cursor-not-allowed',
  // Ocupada por otra persona justo al intentar reservarla.
  perdida: 'border-2 border-naranja bg-[#d0d5dd] text-gris cursor-not-allowed',
}

const textos: Record<EstadoSilla, string> = {
  libre: 'libre',
  tuya: 'elegida por ti',
  ocupada: 'ocupada',
  perdida: 'la acaba de tomar otra persona',
}

interface SillaProps {
  numero: number
  estado: EstadoSilla
  procesando: boolean
  onAlternar: (numero: number) => void
}

export function Silla({ numero, estado, procesando, onAlternar }: SillaProps) {
  const noDisponible = estado === 'ocupada' || estado === 'perdida'
  return (
    <button
      type="button"
      onClick={() => onAlternar(numero)}
      disabled={noDisponible}
      aria-pressed={estado === 'tuya'}
      aria-label={`Silla ${numero}, ${textos[estado]}`}
      className={`flex size-[42px] items-center justify-center rounded-[10px] text-sm font-bold transition-[color,background-color,border-color,box-shadow,scale] duration-150 ease-out active:scale-95 disabled:active:scale-100 motion-reduce:transition-none ${estilos[estado]} ${
        procesando ? 'animate-pulse motion-reduce:animate-none' : ''
      }`}
    >
      {numero}
    </button>
  )
}
