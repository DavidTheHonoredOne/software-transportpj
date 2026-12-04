const MODULOS = 21

function hash(texto: string): number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const enBuscador = (f: number, c: number) => {
  const esquina = (f0: number, c0: number) => f >= f0 && f < f0 + 7 && c >= c0 && c < c0 + 7
  return esquina(0, 0) || esquina(0, MODULOS - 7) || esquina(MODULOS - 7, 0)
}

const moduloBuscador = (f: number, c: number) => {
  const ff = f % (MODULOS - 7) === f ? f : f - (MODULOS - 7)
  const cc = c % (MODULOS - 7) === c ? c : c - (MODULOS - 7)
  const borde = ff === 0 || ff === 6 || cc === 0 || cc === 6
  const centro = ff >= 2 && ff <= 4 && cc >= 2 && cc <= 4
  return borde || centro
}

interface CodigoQrProps {
  /** Contenido del tiquete (Tiquete.codigo) */
  texto: string
  tamano?: number
}

/**
 * Código visual tipo QR generado a partir del código del tiquete (siempre el mismo dibujo para el mismo código).
 * Es una representación: no se puede escanear. Para un QR real habría que agregar una librería (ver README).
 */
export function CodigoQr({ texto, tamano = 116 }: CodigoQrProps) {
  let semilla = hash(texto)
  const celdas: [number, number][] = []
  for (let f = 0; f < MODULOS; f++) {
    for (let c = 0; c < MODULOS; c++) {
      if (enBuscador(f, c)) {
        if (moduloBuscador(f, c)) celdas.push([f, c])
        continue
      }
      // Separación blanca alrededor de los buscadores
      if ((f < 8 && (c < 8 || c > MODULOS - 9)) || (f > MODULOS - 9 && c < 8)) continue
      semilla = (Math.imul(semilla, 1103515245) + 12345) >>> 0
      if ((semilla >>> 16) % 2 === 0) celdas.push([f, c])
    }
  }
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox={`-1 -1 ${MODULOS + 2} ${MODULOS + 2}`}
      role="img"
      aria-label={`Código del tiquete ${texto}`}
      shapeRendering="crispEdges"
    >
      <rect x="-1" y="-1" width={MODULOS + 2} height={MODULOS + 2} fill="#fff" rx="1" />
      {celdas.map(([f, c]) => (
        <rect key={`${f}-${c}`} x={c} y={f} width="1" height="1" fill="#101828" />
      ))}
    </svg>
  )
}
