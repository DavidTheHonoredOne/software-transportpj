import { useRef, type MouseEvent } from 'react'
import { etiquetaParaAncho, medirTexto, rangoCorto, rangoLargo } from '../etiquetasAgenda'
import {
  ANCHO_NOMBRE,
  ANCHO_PISTA,
  aPx,
  HORA_INICIO,
  huecosLibres,
  PX_POR_HORA,
  PX_POR_MIN,
  textoLibre,
  tramoVisible,
  type Intervalo,
} from '../tablero'
import { BloqueAgenda } from './BloqueAgenda'

export interface ViajeTablero extends Intervalo {
  id: string
  origen: string
  destino: string
  /** Dato extra para el tooltip: conductor (en buses) o bus (en conductores) */
  extra?: string
}

export interface DatosFilaTablero {
  id: string
  sigla: string
  titulo: string
  /** "TPK-152 · 40 sillas · 2 viajes" o "Licencia C2 · 1 viaje" */
  subtitulo: string
  bloques: ViajeTablero[]
  /** Es el bus o conductor elegido en el formulario */
  elegida: boolean
  /** El viaje nuevo choca con un viaje de esta fila */
  cruza: boolean
}

export interface ViajeNuevoTablero extends Intervalo {
  origen: string
  destino: string
}

interface FilaTableroProps {
  fila: DatosFilaTablero
  nuevo: ViajeNuevoTablero | null
  /** Texto del botón: "Elegir Bus N.º 152 (2 viajes)" */
  etiquetaBoton: string
  tooltipId: string
  tooltipClave: string | null
  onMostrar: (clave: string, texto: string) => (el: HTMLElement) => void
  onOcultar: () => void
  /** Minuto del día donde se hizo clic, o null si fue con teclado o sobre el nombre */
  onElegir: (minuto: number | null) => void
}

const FUENTE_LIBRE = '600 12px Manrope, ui-sans-serif, system-ui, sans-serif'
const porciento = (px: number) => (px / ANCHO_PISTA) * 100
const ANCHO_MIN_PX = 10

const descripcionViaje = (b: { origen: string; destino: string; inicio: number; fin: number; extra?: string }) =>
  `${b.origen} → ${b.destino} · ${rangoLargo(b.inicio, b.fin)}${b.fin >= 24 * 60 ? ' (día siguiente)' : ''}${b.extra ? ` · ${b.extra}` : ''}`

/**
 * Una fila del tablero: nombre fijo a la izquierda y la pista de horas con sus viajes.
 * Toda la fila es un botón (clic en un espacio libre = elegir y poner la hora);
 * las barras de viaje quedan encima y solo muestran su tooltip.
 */
export function FilaTablero({
  fila,
  nuevo,
  etiquetaBoton,
  tooltipId,
  tooltipClave,
  onMostrar,
  onOcultar,
  onElegir,
}: FilaTableroProps) {
  const pistaRef = useRef<HTMLDivElement>(null)
  const nombreRef = useRef<HTMLDivElement>(null)

  const alHacerClic = (e: MouseEvent<HTMLButtonElement>) => {
    const pista = pistaRef.current
    const nombre = nombreRef.current
    // detail 0 = activado con teclado: solo elige la fila, sin cambiar la hora.
    if (e.detail === 0 || !pista || !nombre || e.clientX <= nombre.getBoundingClientRect().right) {
      onElegir(null)
      return
    }
    onElegir(HORA_INICIO + (e.clientX - pista.getBoundingClientRect().left) / PX_POR_MIN)
  }

  const ancho = (b: Intervalo) => Math.max(ANCHO_MIN_PX, aPx(b.fin) - aPx(b.inicio))
  const nuevoAqui = fila.elegida ? nuevo : null

  const etiqueta = (b: ViajeNuevoTablero & { titulo?: string }) => {
    const e = etiquetaParaAncho(ancho(b), b)
    // En el tablero la hora va corta ("12:30–2:45"); la larga queda en el tooltip.
    return { ...e, detalle: e.detalle ? rangoCorto(b.inicio, b.fin) : null }
  }

  return (
    <div className={`group relative flex h-[60px] border-b border-borde last:border-b-0 ${fila.elegida ? 'bg-azul-claro' : 'bg-white'}`}>
      <button
        type="button"
        aria-label={etiquetaBoton}
        aria-pressed={fila.elegida}
        onClick={alHacerClic}
        className={`peer absolute inset-0 z-0 cursor-pointer outline-none ${fila.elegida ? '' : 'hover:bg-[#f5f8ff]'}`}
      />

      <div
        ref={nombreRef}
        aria-hidden="true"
        className={`pointer-events-none sticky left-0 z-[4] flex shrink-0 items-center gap-3 border-r border-borde px-4 ${
          fila.elegida ? 'bg-azul-claro shadow-[inset_3px_0_0_#1d4ed8]' : 'bg-white group-hover:bg-[#f5f8ff]'
        }`}
        style={{ width: ANCHO_NOMBRE }}
      >
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-extrabold text-white ${
            fila.elegida ? 'bg-azul' : 'bg-oscuro'
          }`}
        >
          {fila.sigla}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm leading-tight font-bold text-oscuro">{fila.titulo}</span>
          <span className="block truncate text-xs text-gris">{fila.subtitulo}</span>
        </span>
      </div>

      <div
        ref={pistaRef}
        role="list"
        aria-label={`Viajes de ${fila.titulo}`}
        className="pointer-events-none relative h-full shrink-0"
        style={{
          width: ANCHO_PISTA,
          backgroundImage: 'linear-gradient(to right, #eaecf0 1px, transparent 1px)',
          backgroundSize: `${PX_POR_HORA}px 100%`,
        }}
      >
        {huecosLibres(fila.bloques).map((h) => {
          const tramo = tramoVisible(h, nuevoAqui)
          const texto = textoLibre(h)
          const espacio = aPx(tramo.fin) - aPx(tramo.inicio)
          if (medirTexto(texto, FUENTE_LIBRE) + 16 > espacio) return null
          return (
            <span
              key={`libre-${h.inicio}`}
              aria-hidden="true"
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-xs font-semibold whitespace-nowrap text-gris-claro"
              style={{ left: aPx((tramo.inicio + tramo.fin) / 2) }}
            >
              {texto}
            </span>
          )
        })}

        {fila.bloques.map((b) => {
          const clave = `${fila.id}-${b.id}`
          const descripcion = descripcionViaje(b)
          return (
            <BloqueAgenda
              key={b.id}
              izquierda={porciento(aPx(b.inicio))}
              ancho={porciento(ancho(b))}
              etiqueta={etiqueta(b)}
              descripcion={descripcion}
              clases="pointer-events-auto z-[2] border-[#b2ccff] bg-[#e0eaff] text-[#1e3a8a]"
              tooltipId={tooltipId}
              tooltipVisible={tooltipClave === clave}
              onMostrar={onMostrar(clave, descripcion)}
              onOcultar={onOcultar}
            />
          )
        })}

        {nuevoAqui &&
          (() => {
            const titulo = fila.cruza ? 'Se cruza' : 'Viaje nuevo'
            const descripcion = `${titulo}: ${descripcionViaje(nuevoAqui)}`
            const clave = `${fila.id}-nuevo`
            return (
              <BloqueAgenda
                izquierda={porciento(aPx(nuevoAqui.inicio))}
                ancho={porciento(ancho(nuevoAqui))}
                etiqueta={etiqueta({ ...nuevoAqui, titulo })}
                descripcion={descripcion}
                clases={`pointer-events-auto z-[2] text-white shadow-[0_4px_12px_rgba(16,24,40,0.18)] transition-[left,width,background-color] duration-200 motion-reduce:transition-none ${
                  fila.cruza ? 'border-[#d92d20] bg-[#f04438]' : 'border-[#079455] bg-[#17b26a]'
                }`}
                tooltipId={tooltipId}
                tooltipVisible={tooltipClave === clave}
                onMostrar={onMostrar(clave, descripcion)}
                onOcultar={onOcultar}
              />
            )
          })()}
      </div>

      {/* Anillo de foco de la fila (el botón queda debajo del nombre y de las barras) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[4] opacity-0 ring-2 ring-azul ring-inset peer-focus-visible:opacity-100"
      />
    </div>
  )
}
