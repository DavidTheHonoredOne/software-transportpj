import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

interface CodigoQrProps {
  /** Contenido del tiquete (Tiquete.codigo) */
  texto: string
  tamano?: number
}

/**
 * Código QR real que apunta a la vista pública de verificación del tiquete.
 * Cualquier celular puede escanearlo y abrir la página de verificación.
 */
export function CodigoQr({ texto, tamano = 116 }: CodigoQrProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCargando(true)
    setError(false)

    const url = `${window.location.origin}/verificar-tiquete?codigo=${encodeURIComponent(texto)}`

    QRCode.toDataURL(url, { width: tamano, margin: 2 })
      .then((d: string) => {
        setDataUrl(d)
        setCargando(false)
      })
      .catch((err: Error) => {
        console.error('Error generando código QR:', err)
        setError(true)
        setCargando(false)
      })
  }, [texto, tamano])

  if (cargando) {
    return (
      <svg
        width={tamano}
        height={tamano}
        viewBox={`0 0 ${tamano} ${tamano}`}
        role="img"
        aria-label={`Generando código QR del tiquete ${texto}`}
        shapeRendering="crispEdges"
      >
        <rect width={tamano} height={tamano} fill="#fff" />
        <text
          x={tamano / 2}
          y={tamano / 2 - 6}
          fontSize={Math.max(tamano / 8, 7)}
          fill="#999"
          textAnchor="middle"
          dominantBaseline="middle"
        >
          QR…
        </text>
      </svg>
    )
  }

  if (error || !dataUrl) {
    return (
      <svg
        width={tamano}
        height={tamano}
        viewBox={`0 0 ${tamano} ${tamano}`}
        role="img"
        aria-label={`Error generando QR del tiquete ${texto}`}
        shapeRendering="crispEdges"
      >
        <rect width={tamano} height={tamano} fill="#fff" />
        <text
          x={tamano / 2}
          y={tamano / 2 - 6}
          fontSize={Math.max(tamano / 10, 6)}
          fill="#e53e3e"
          textAnchor="middle"
          dominantBaseline="middle"
        >
          QR
        </text>
        <text
          x={tamano / 2}
          y={tamano / 2 + 10}
          fontSize={Math.max(tamano / 14, 5)}
          fill="#999"
          textAnchor="middle"
          dominantBaseline="middle"
        >
          error
        </text>
      </svg>
    )
  }

  return (
    <img
      src={dataUrl}
      alt={`Código del tiquete ${texto}`}
      width={tamano}
      height={tamano}
      style={{ imageRendering: 'crisp-edges' as const }}
    />
  )
}
