import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Icono } from '@/components/Icono'
import { etiquetaParaAncho, rangoLargo } from '../etiquetasAgenda'
import { horaLegible } from '../utilidades'
import { BloqueAgenda } from './BloqueAgenda'

const INICIO = 4 * 60
const FIN = 24 * 60
const RANGO = FIN - INICIO
const MARCAS = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22]
/** Ancho mínimo visible de un bloque, en % */
const ANCHO_MIN = 3

const pos = (min: number) => ((Math.min(FIN, Math.max(INICIO, min)) - INICIO) / RANGO) * 100

export interface ViajeAgenda {
  id: string
  inicio: number
  fin: number
  origen: string
  destino: string
}

export interface FilaAgenda {
  sigla: string
  titulo: string
  subtitulo: string
  oscura?: boolean
  bloques: ViajeAgenda[]
  cruza: boolean
  /** Por qué el viaje nuevo no sirve en esta fila (si cruza) */
  motivo?: string
}

interface NuevoViaje {
  inicio: number
  fin: number
  origen: string
  destino: string
}

interface DisponibilidadDiaProps {
  fechaTexto: string
  filas: FilaAgenda[]
  nuevo: NuevoViaje | null
  /** Motivo escrito del viaje nuevo: verde si no hay cruce, rojo si lo hay */
  motivoNuevo: { texto: string; cruza: boolean } | null
  /** Minutos desde medianoche si la fecha es hoy */
  ahora: number | null
  /** La agenda se está recargando (p. ej. después de programar) */
  actualizando?: boolean
}

interface Tooltip {
  clave: string
  texto: string
  x: number
  y: number
}

/**
 * Línea de tiempo del día (4 a. m. – 12 a. m.): una fila para el bus y otra para el conductor.
 * Viajes existentes en azul claro; el nuevo en verde si está libre o rojo si se cruza.
 * Cada bloque escribe solo lo que cabe (ruta, abreviatura u hora) y el detalle va en un tooltip.
 */
export function DisponibilidadDia({ fechaTexto, filas, nuevo, motivoNuevo, ahora, actualizando = false }: DisponibilidadDiaProps) {
  const seccionRef = useRef<HTMLElement>(null)
  const pistaRef = useRef<HTMLDivElement>(null)
  const [anchoPista, setAnchoPista] = useState(0)
  const [tooltip, setTooltip] = useState<Tooltip | null>(null)
  const tooltipId = useId()

  useLayoutEffect(() => {
    const pista = pistaRef.current
    if (!pista) return
    setAnchoPista(pista.getBoundingClientRect().width)
    const observador = new ResizeObserver(([entrada]) => setAnchoPista(entrada.contentRect.width))
    observador.observe(pista)
    return () => observador.disconnect()
  }, [])

  const mostrar = (clave: string, texto: string) => (el: HTMLElement) => {
    const seccion = seccionRef.current
    if (!seccion) return
    const base = seccion.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const x = Math.min(Math.max(r.left + r.width / 2 - base.left, 130), base.width - 130)
    setTooltip({ clave, texto, x, y: r.top - base.top - 6 })
  }
  const ocultar = () => setTooltip(null)

  const anchoDe = (b: { inicio: number; fin: number }) => Math.max(ANCHO_MIN, pos(b.fin) - pos(b.inicio))
  const px = (porcentaje: number) => (porcentaje / 100) * anchoPista

  return (
    <section ref={seccionRef} aria-labelledby="titulo-disponibilidad" className="relative rounded-tarjeta border border-borde bg-white p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="titulo-disponibilidad" className="flex items-center gap-2 text-lg font-bold text-oscuro">
            Disponibilidad del día
            {actualizando && <span className="pulso-suave text-xs font-semibold text-gris">Actualizando…</span>}
          </h2>
          <p className="text-sm text-gris">{fechaTexto}</p>
        </div>
        <ul className="flex flex-wrap gap-4 text-xs font-semibold text-gris" aria-label="Convenciones">
          <li className="flex items-center gap-1.5"><span className="size-3 rounded border border-[#b2ccff] bg-azul-claro" />Ya programado</li>
          <li className="flex items-center gap-1.5"><span className="size-3 rounded bg-[#17b26a]" />Viaje nuevo</li>
          <li className="flex items-center gap-1.5"><span className="size-3 rounded bg-[#f04438]" />Se cruza</li>
          <li className="flex items-center gap-1.5"><span className="h-3 w-0.5 bg-naranja" />Hora actual</li>
        </ul>
      </div>

      <div className="mt-5 overflow-x-auto" onScroll={ocultar}>
        <div className="grid min-w-[760px] grid-cols-[200px_1fr] gap-x-4">
          <div />
          <div className="relative h-6 text-[11px] font-semibold text-gris-claro" aria-hidden="true">
            {MARCAS.map((h) => (
              <span key={h} className="absolute -translate-x-1/2" style={{ left: `${pos(h * 60)}%` }}>
                {horaLegible(h * 60).replace(':00', '')}
              </span>
            ))}
          </div>

          <div className="flex flex-col">
            {filas.map((f) => (
              <div key={f.titulo} className="flex h-[72px] items-center gap-3">
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-campo text-xs font-extrabold text-white ${
                    f.oscura ? 'bg-oscuro' : 'bg-azul'
                  }`}
                  aria-hidden="true"
                >
                  {f.sigla}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] leading-tight font-bold break-words text-oscuro">{f.titulo}</p>
                  <p className="text-xs break-words text-gris">{f.subtitulo}</p>
                </div>
              </div>
            ))}
          </div>

          <div ref={pistaRef} className="relative overflow-hidden rounded-campo bg-white">
            {/* Franjas alternadas cada 2 horas */}
            {MARCAS.map((h, i) => (
              <span
                key={h}
                aria-hidden="true"
                className={`absolute inset-y-0 ${i % 2 === 0 ? 'bg-fondo' : 'bg-white'}`}
                style={{ left: `${pos(h * 60)}%`, width: `${(120 / RANGO) * 100}%` }}
              />
            ))}

            {nuevo && (
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 border-x border-dashed transition-[left,width,background-color] duration-200 motion-reduce:transition-none ${
                  motivoNuevo?.cruza ? 'border-[#f04438]/50 bg-rojo-claro/70' : 'border-[#17b26a]/50 bg-verde-claro/70'
                }`}
                style={{ left: `${pos(nuevo.inicio)}%`, width: `${pos(nuevo.fin) - pos(nuevo.inicio)}%` }}
              />
            )}

            {filas.map((f) => (
              <div key={f.titulo} className="relative h-[72px]" role="list" aria-label={`Viajes de ${f.titulo}`}>
                {f.bloques.map((b) => {
                  const ancho = anchoDe(b)
                  const descripcion = `${b.origen} → ${b.destino}, ${rangoLargo(b.inicio, b.fin)}`
                  const clave = `${f.titulo}-${b.id}`
                  return (
                    <BloqueAgenda
                      key={b.id}
                      izquierda={pos(b.inicio)}
                      ancho={ancho}
                      etiqueta={etiquetaParaAncho(px(ancho), b)}
                      descripcion={descripcion}
                      clases="border-[#b2ccff] bg-azul-claro text-oscuro"
                      tooltipId={tooltipId}
                      tooltipVisible={tooltip?.clave === clave}
                      onMostrar={mostrar(clave, descripcion)}
                      onOcultar={ocultar}
                    />
                  )
                })}
                {nuevo && (() => {
                  const ancho = anchoDe(nuevo)
                  const titulo = f.cruza ? 'Se cruza' : 'Viaje nuevo'
                  const descripcion = `${titulo}: ${nuevo.origen} → ${nuevo.destino}, ${rangoLargo(nuevo.inicio, nuevo.fin)}${
                    f.cruza && f.motivo ? `. ${f.motivo}` : ''
                  }`
                  const clave = `${f.titulo}-nuevo`
                  return (
                    <BloqueAgenda
                      izquierda={pos(nuevo.inicio)}
                      ancho={ancho}
                      etiqueta={etiquetaParaAncho(px(ancho), nuevo)}
                      descripcion={descripcion}
                      clases={f.cruza ? 'border-[#d92d20] bg-[#f04438] text-white' : 'border-[#079455] bg-[#17b26a] text-white'}
                      tooltipId={tooltipId}
                      tooltipVisible={tooltip?.clave === clave}
                      onMostrar={mostrar(clave, descripcion)}
                      onOcultar={ocultar}
                    />
                  )
                })()}
              </div>
            ))}

            {ahora !== null && ahora >= INICIO && (
              <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos(ahora)}%` }} aria-hidden="true">
                <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-naranja" />
                <span className="absolute top-0 -translate-x-1/2 rounded bg-naranja px-1.5 py-0.5 text-[10px] font-bold text-white">
                  Ahora
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {motivoNuevo && (
        <p
          className={`mt-4 flex items-start gap-2 text-sm font-semibold ${motivoNuevo.cruza ? 'text-rojo' : 'text-verde'}`}
          aria-live="polite"
        >
          <Icono nombre={motivoNuevo.cruza ? 'x' : 'check'} tamano={16} strokeWidth={3} className="mt-0.5 shrink-0" />
          {motivoNuevo.texto}
        </p>
      )}

      {tooltip && (
        <div
          id={tooltipId}
          role="tooltip"
          className="aparecer pointer-events-none absolute z-30 max-w-[260px] -translate-x-1/2 -translate-y-full rounded-lg bg-oscuro px-3 py-2 text-xs font-semibold text-white shadow-flotante"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          {tooltip.texto}
        </div>
      )}
    </section>
  )
}
