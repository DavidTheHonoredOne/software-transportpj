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

/** Bus 2 + 2: sillas 1–2 a la izquierda del pasillo y 3–4 a la derecha, fila por fila. */
export function MapaBus({ capacidad, ocupadas, mias, perdidas, procesando, deshabilitado, onAlternar }: MapaBusProps) {
  const filas = Array.from({ length: Math.ceil(capacidad / 4) }, (_, f) =>
    [1, 2, 3, 4].map((k) => f * 4 + k).filter((n) => n <= capacidad),
  )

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

  return (
    <div
      className={`rounded-[28px] bg-[#f2f4f7] px-4 pt-5 pb-4 ${deshabilitado ? 'pointer-events-none opacity-60' : ''}`}
      role="group"
      aria-label="Mapa de sillas del bus"
    >
      <p className="mb-3 text-right text-xs font-bold tracking-wider text-gris">CONDUCTOR</p>
      <div className="flex flex-col gap-2">
        {filas.map((fila) => (
          <div key={fila[0]} className="flex justify-between">
            <div className="flex gap-2">
              {fila.slice(0, 2).map((n) => (
                <Silla key={n} numero={n} estado={estadoDe(n)} procesando={enProceso(n)} onAlternar={onAlternar} />
              ))}
            </div>
            <div className="flex gap-2">
              {fila.slice(2).map((n) => (
                <Silla key={n} numero={n} estado={estadoDe(n)} procesando={enProceso(n)} onAlternar={onAlternar} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
