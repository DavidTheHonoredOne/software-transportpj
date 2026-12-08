import { distribuirSillas } from '@/lib/distribucionSillas'
import { Silla, type EstadoSilla } from './Silla'

interface MapaBusProps {
  capacidad: number
  /** Sillas ocupadas por otras personas */
  ocupadas: number[]
  mias: number[]
  /** Sillas que otra persona tomó al intentar reservarlas */
  perdidas: number[]
  /** Sillas de la petición en curso (para animarlas) */
  procesando: number[] | null
  deshabilitado: boolean
  onAlternar: (silla: number) => void
}

/**
 * Bus 2 + 2: dos sillas a cada lado del pasillo, fila por fila. Con capacidad impar la silla 1 va
 * sola en la primera fila, a la derecha (junto a la puerta).
 */
export function MapaBus({ capacidad, ocupadas, mias, perdidas, procesando, deshabilitado, onAlternar }: MapaBusProps) {
  const filas = distribuirSillas(capacidad)

  const estadoDe = (n: number): EstadoSilla => {
    if (mias.includes(n)) return 'tuya'
    if (perdidas.includes(n)) return 'perdida'
    if (ocupadas.includes(n)) return 'ocupada'
    return 'libre'
  }

  const enProceso = (n: number) => {
    if (!procesando) return false
    return procesando.includes(n) !== mias.includes(n)
  }

  const pintar = (n: number | null, k: number) =>
    n === null ? (
      <span key={`hueco-${k}`} className="size-[42px]" aria-hidden="true" />
    ) : (
      <Silla key={n} numero={n} estado={estadoDe(n)} procesando={enProceso(n)} onAlternar={onAlternar} />
    )

  return (
    <div
      className={`rounded-[28px] bg-[#f2f4f7] px-4 pt-5 pb-4 ${deshabilitado ? 'pointer-events-none opacity-60' : ''}`}
      role="group"
      aria-label="Mapa de sillas del bus"
    >
      <p className="mb-3 flex justify-between text-xs font-bold tracking-wider text-gris" aria-hidden="true">
        <span>CONDUCTOR</span>
        <span>PUERTA</span>
      </p>
      <div className="flex flex-col gap-2">
        {filas.map((fila, i) => (
          <div key={i} className="flex justify-between">
            <div className="flex gap-2">{fila.izquierda.map(pintar)}</div>
            <div className="flex gap-2">{fila.derecha.map(pintar)}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
