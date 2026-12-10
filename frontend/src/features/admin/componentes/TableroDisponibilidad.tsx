import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Icono } from '@/components/Icono'
import { ANCHO_NOMBRE, ANCHO_PISTA, aPx, etiquetaDia, etiquetaHora, HORA_FIN, HORA_INICIO, HORAS, PX_POR_HORA } from '../tablero'
import { horaLegible } from '../utilidades'
import { FilaTablero, type DatosFilaTablero, type ViajeNuevoTablero } from './FilaTablero'
import { NavegacionDia } from './NavegacionDia'

export type PestanaTablero = 'buses' | 'conductores'

export interface PieTablero {
  libre: boolean
  titulo: string
  detalle: string
}

interface TableroDisponibilidadProps {
  /** Día del tablero (YYYY-MM-DD) o vacío si la fecha del formulario no es válida */
  fecha: string
  hoy: string
  onCambiarFecha: (fecha: string) => void
  /** Todavía no llegan los viajes del día */
  cargando: boolean
  /** Se están recargando (p. ej. después de programar) */
  actualizando: boolean
  buses: DatosFilaTablero[]
  conductores: DatosFilaTablero[]
  /** Cuántos no se muestran por no tener viajes ese día */
  sinViajes: Record<PestanaTablero, number>
  nuevo: ViajeNuevoTablero | null
  pie: Record<PestanaTablero, PieTablero | null>
  /** Minutos desde medianoche si el día es hoy */
  ahora: number | null
  onElegir: (pestana: PestanaTablero, id: string, minuto: number | null) => void
}

interface Tooltip {
  clave: string
  texto: string
  x: number
  y: number
}

const TEXTOS: Record<PestanaTablero, { titulo: string; columna: string; uno: string; varios: string; elegir: string }> = {
  buses: { titulo: 'Buses', columna: 'BUS', uno: 'bus', varios: 'buses', elegir: 'bus' },
  conductores: { titulo: 'Conductores', columna: 'CONDUCTOR', uno: 'conductor', varios: 'conductores', elegir: 'conductor' },
}

const viajesTexto = (n: number) => `${n} ${n === 1 ? 'viaje' : 'viajes'}`

/**
 * Tablero horizontal de disponibilidad: una fila por bus (o conductor) con viajes ese día,
 * columnas por hora de 4 a. m. a 10 p. m., el viaje nuevo en verde o rojo y un pie con el veredicto.
 */
export function TableroDisponibilidad({
  fecha,
  hoy,
  onCambiarFecha,
  cargando,
  actualizando,
  buses,
  conductores,
  sinViajes,
  nuevo,
  pie,
  ahora,
  onElegir,
}: TableroDisponibilidadProps) {
  const [pestana, setPestana] = useState<PestanaTablero>('buses')
  const [tooltip, setTooltip] = useState<Tooltip | null>(null)
  const seccionRef = useRef<HTMLElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const pestanasRef = useRef<Record<PestanaTablero, HTMLButtonElement | null>>({ buses: null, conductores: null })
  const tooltipId = useId()
  const idBase = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  // Mientras se cargan los viajes de otro día se conserva la altura anterior: así la página no salta.
  const [alturaPrevia, setAlturaPrevia] = useState(0)
  useEffect(() => {
    const panel = panelRef.current
    if (!panel || cargando) return
    const observador = new ResizeObserver(([entrada]) => setAlturaPrevia(entrada.contentRect.height))
    observador.observe(panel)
    return () => observador.disconnect()
  }, [cargando])

  const filas = pestana === 'buses' ? buses : conductores
  const textos = TEXTOS[pestana]
  const conViajes = (lista: DatosFilaTablero[]) => lista.filter((f) => f.bloques.length > 0).length
  const horaActual = ahora !== null ? Math.floor(ahora / 60) : null
  const ahoraVisible = ahora !== null && ahora >= HORA_INICIO && ahora < HORA_FIN

  // Al cambiar de día, de pestaña o de hora, se lleva el scroll a lo importante si no está a la vista:
  // el viaje nuevo, si no la hora actual, si no el primer viaje.
  const primerViaje = Math.min(...filas.flatMap((f) => f.bloques.map((b) => b.inicio)), HORA_FIN)
  const objetivo = nuevo?.inicio ?? (ahoraVisible ? ahora : null) ?? (primerViaje < HORA_FIN ? primerViaje : HORA_INICIO)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const x = aPx(objetivo)
    const visible = el.clientWidth - ANCHO_NOMBRE
    if (x < el.scrollLeft + 24 || x > el.scrollLeft + visible - 160) el.scrollLeft = Math.max(0, x - PX_POR_HORA)
  }, [objetivo, fecha, pestana, cargando])

  const mostrar = (clave: string, texto: string) => (el: HTMLElement) => {
    const seccion = seccionRef.current
    if (!seccion) return
    const base = seccion.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const x = Math.min(Math.max(r.left + r.width / 2 - base.left, 140), base.width - 140)
    setTooltip({ clave, texto, x, y: r.top - base.top - 6 })
  }
  const ocultar = () => setTooltip(null)

  const cambiarPestana = (p: PestanaTablero) => {
    setPestana(p)
    ocultar()
  }
  const teclaPestana = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const otra: PestanaTablero =
      e.key === 'Home' ? 'buses' : e.key === 'End' ? 'conductores' : pestana === 'buses' ? 'conductores' : 'buses'
    cambiarPestana(otra)
    pestanasRef.current[otra]?.focus()
  }

  const piePestana = pie[pestana]
  const ocultos = sinViajes[pestana]

  return (
    <section ref={seccionRef} aria-labelledby={`${idBase}-titulo`} className="relative rounded-tarjeta border border-borde bg-white">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-6">
        <div className="min-w-0">
          <h2 id={`${idBase}-titulo`} className="flex items-center gap-2 text-lg font-bold text-oscuro">
            Disponibilidad del día
            {actualizando && <span className="pulso-suave text-xs font-semibold text-gris">Actualizando…</span>}
          </h2>
          <p className="text-sm font-semibold text-oscuro">{fecha ? etiquetaDia(fecha, hoy) : 'Elige una fecha válida'}</p>
          <p className="mt-1 text-sm text-gris">
            Se muestran los {textos.varios} con viajes ese día. Haz clic en un espacio libre para elegir {textos.elegir} y hora.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Ver disponibilidad de" className="flex rounded-campo bg-[#f2f4f7] p-1">
            {(['buses', 'conductores'] as PestanaTablero[]).map((p) => {
              const activa = p === pestana
              return (
                <button
                  key={p}
                  ref={(el) => {
                    pestanasRef.current[p] = el
                  }}
                  type="button"
                  role="tab"
                  id={`${idBase}-pestana-${p}`}
                  aria-selected={activa}
                  aria-controls={`${idBase}-panel`}
                  tabIndex={activa ? 0 : -1}
                  onClick={() => cambiarPestana(p)}
                  onKeyDown={teclaPestana}
                  className={`h-8 rounded-[9px] px-3 text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none ${
                    activa ? 'bg-white text-oscuro shadow-[0_1px_3px_rgba(16,24,40,0.12)]' : 'text-gris hover:text-oscuro'
                  }`}
                >
                  {TEXTOS[p].titulo} ({conViajes(p === 'buses' ? buses : conductores)})
                </button>
              )
            })}
          </div>
          <NavegacionDia fecha={fecha} hoy={hoy} onCambiar={onCambiarFecha} />
        </div>
      </div>

      {/* Leyenda */}
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-y border-borde bg-[#fcfcfd] px-6 py-3 text-xs font-semibold text-gris" aria-label="Convenciones">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded border border-[#b2ccff] bg-[#e0eaff]" />
          Viaje programado
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded border border-dashed border-gris-claro bg-white" />
          Libre
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded bg-[#17b26a]" />
          Viaje nuevo
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded bg-[#f04438]" />
          Se cruza
        </li>
        {ahora !== null && (
          <li className="flex items-center gap-1.5">
            <span className="h-3.5 w-0.5 bg-naranja" />
            Ahora
          </li>
        )}
      </ul>

      {/* Tabla con scroll propio: nombres y horas fijos */}
      <div ref={scrollRef} className="relative max-h-[432px] overflow-auto overscroll-contain" onScroll={ocultar}>
        <div className="relative" style={{ width: ANCHO_NOMBRE + ANCHO_PISTA }}>
          <div className="sticky top-0 z-[5] flex h-11 border-b border-borde bg-white">
            <div
              className="sticky left-0 z-[6] flex shrink-0 items-center border-r border-borde bg-white px-4 text-xs font-bold tracking-wider text-gris"
              style={{ width: ANCHO_NOMBRE }}
            >
              {textos.columna}
            </div>
            <div className="relative flex shrink-0" style={{ width: ANCHO_PISTA }} aria-hidden="true">
              {HORAS.map((h) => (
                <div
                  key={h}
                  className={`flex shrink-0 items-center border-l border-[#eaecf0] px-2 text-xs font-semibold whitespace-nowrap ${
                    h === horaActual ? 'bg-naranja-claro text-naranja' : 'text-gris'
                  }`}
                  style={{ width: PX_POR_HORA }}
                >
                  {etiquetaHora(h)}
                </div>
              ))}
              {ahoraVisible && (
                <span
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-md bg-naranja px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-white"
                  style={{ left: aPx(ahora) }}
                >
                  Ahora {horaLegible(ahora).replace(/ [ap]\. m\.$/, '')}
                </span>
              )}
            </div>
          </div>

          <div ref={panelRef} id={`${idBase}-panel`} role="tabpanel" aria-labelledby={`${idBase}-pestana-${pestana}`} className="relative">
            {cargando ? (
              <p
                className="pulso-suave sticky left-0 px-6 py-8 text-sm text-gris"
                style={{ width: 'min(100%, 640px)', minHeight: alturaPrevia }}
              >
                Cargando los viajes del día…
              </p>
            ) : filas.length === 0 ? (
              <p className="sticky left-0 px-6 py-8 text-sm text-gris" style={{ width: 'min(100%, 640px)' }}>
                {fecha ? `No hay ${textos.varios} con viajes este día.` : 'Elige una fecha válida para ver la disponibilidad.'}
              </p>
            ) : (
              <>
                {filas.map((f) => (
                  <FilaTablero
                    key={f.id}
                    fila={f}
                    nuevo={nuevo}
                    etiquetaBoton={`Elegir ${f.titulo} (${viajesTexto(f.bloques.length)})`}
                    tooltipId={tooltipId}
                    tooltipClave={tooltip?.clave ?? null}
                    onMostrar={mostrar}
                    onOcultar={ocultar}
                    onElegir={(minuto) => onElegir(pestana, f.id, minuto)}
                  />
                ))}

                {/* Columna de la hora actual */}
                {horaActual !== null && horaActual * 60 >= HORA_INICIO && horaActual * 60 < HORA_FIN && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 z-[1] bg-naranja-claro/60"
                    style={{ left: ANCHO_NOMBRE + aPx(horaActual * 60), width: PX_POR_HORA }}
                  />
                )}

                {/* Franja del viaje nuevo en todas las filas, para comparar de un vistazo */}
                {nuevo && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 z-[1] border-x border-dashed border-[#17b26a]/60 bg-[#17b26a]/[0.07] transition-[left,width] duration-200 motion-reduce:transition-none"
                    style={{ left: ANCHO_NOMBRE + aPx(nuevo.inicio), width: Math.max(2, aPx(nuevo.fin) - aPx(nuevo.inicio)) }}
                  />
                )}

                {/* Línea "Ahora" */}
                {ahoraVisible && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 z-[3] w-0.5 -translate-x-1/2 bg-naranja"
                    style={{ left: ANCHO_NOMBRE + aPx(ahora) }}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {ocultos > 0 && !cargando && (
        <p className="border-t border-borde px-6 py-3 text-sm text-gris">
          {ocultos === 1
            ? `1 ${textos.uno} sin viajes este día (no se muestra). Está libre todo el día.`
            : `${ocultos} ${textos.varios} sin viajes este día (no se muestran). Están libres todo el día.`}
        </p>
      )}

      <div aria-live="polite">
        {piePestana && (
          <div
            className={`flex items-center gap-4 rounded-b-tarjeta border-t px-6 py-4 ${
              piePestana.libre ? 'border-[#abefc6] bg-verde-claro' : 'border-[#fecdca] bg-rojo-claro'
            }`}
          >
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-full text-white ${
                piePestana.libre ? 'bg-[#17b26a]' : 'bg-[#f04438]'
              }`}
              aria-hidden="true"
            >
              <Icono nombre={piePestana.libre ? 'check' : 'x'} tamano={18} strokeWidth={3} />
            </span>
            <div className={piePestana.libre ? 'text-verde' : 'text-rojo'}>
              <p className="font-bold">{piePestana.titulo}</p>
              <p className="text-sm">{piePestana.detalle}</p>
            </div>
          </div>
        )}
      </div>

      {tooltip && (
        <div
          id={tooltipId}
          role="tooltip"
          className="aparecer pointer-events-none absolute z-30 max-w-[280px] -translate-x-1/2 -translate-y-full rounded-lg bg-oscuro px-3 py-2 text-xs font-semibold text-white shadow-flotante"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          {tooltip.texto}
        </div>
      )}
    </section>
  )
}
