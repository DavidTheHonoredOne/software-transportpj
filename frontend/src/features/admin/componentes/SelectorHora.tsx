import { useEffect, useId, useRef, useState } from 'react'
import { Icono } from '@/components/Icono'
import { horaLegible, minutosDeHora } from '../utilidades'
import { ColumnaHora, type OpcionColumna } from './ColumnaHora'

const HORA_CAMPO = /^([01]\d|2[0-3]):[0-5]\d$/
const HORAS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const MINUTOS = Array.from({ length: 60 }, (_, m) => m)
const AM = 0
const PM = 1

/** 375 → "06:15" */
const aHoraCampo = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const totalDe = (h12: number, minuto: number, periodo: number) => ((h12 % 12) + (periodo === PM ? 12 : 0)) * 60 + minuto

interface SelectorHoraProps {
  id: string
  /** "HH:mm" (24 h) o vacío */
  valor: string
  /** Minutos desde medianoche: esa hora y las anteriores no se pueden elegir (fecha de hoy). null = todas valen. */
  hastaBloqueada: number | null
  conError?: boolean
  describedBy?: string
  onCambiar: (valor: string) => void
  /** Al cerrar el panel (equivale a salir del campo) */
  onCerrar: (valor: string) => void
}

/**
 * Selector de hora propio: botón que abre un panel con hora, minutos y a. m./p. m.
 * Si la fecha es hoy, las horas que ya pasaron salen deshabilitadas (tachadas) y no se pueden elegir.
 */
export function SelectorHora({ id, valor, hastaBloqueada, conError = false, describedBy, onCambiar, onCerrar }: SelectorHoraProps) {
  const [abierto, setAbierto] = useState(false)
  const contenedorRef = useRef<HTMLDivElement>(null)
  const botonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  // Refs para que el efecto no se repita con cada render (mismo patrón que Modal)
  const valorRef = useRef(valor)
  const cerrarRef = useRef(onCerrar)
  useEffect(() => {
    valorRef.current = valor
    cerrarRef.current = onCerrar
  })

  const total = HORA_CAMPO.test(valor) ? minutosDeHora(valor) : null
  const periodo = total === null ? null : total >= 12 * 60 ? PM : AM
  const h12 = total === null ? null : Math.floor(total / 60) % 12 || 12
  const minuto = total === null ? null : total % 60

  const pasada = (t: number) => hastaBloqueada !== null && t <= hastaBloqueada
  const motivoPasada = hastaBloqueada !== null ? `Ya pasó: elige una hora después de las ${horaLegible(hastaBloqueada)}` : undefined
  // Primera hora válida a partir de `desde` (o null si ninguna)
  const primeraValida = (desde: number, hasta: number) => {
    for (let t = desde; t <= hasta; t++) if (!pasada(t)) return t
    return null
  }

  const cerrar = (devolverFoco: boolean) => {
    setAbierto(false)
    cerrarRef.current(valorRef.current)
    if (devolverFoco) botonRef.current?.focus()
  }

  // Cierra al hacer clic fuera o con Escape.
  useEffect(() => {
    if (!abierto) return
    const alPresionar = (e: MouseEvent) => {
      if (!contenedorRef.current?.contains(e.target as Node)) {
        setAbierto(false)
        cerrarRef.current(valorRef.current)
      }
    }
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setAbierto(false)
        cerrarRef.current(valorRef.current)
        botonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', alPresionar)
    document.addEventListener('keydown', alTeclear)
    return () => {
      document.removeEventListener('mousedown', alPresionar)
      document.removeEventListener('keydown', alTeclear)
    }
  }, [abierto])

  const elegir = (t: number | null) => {
    if (t !== null) onCambiar(aHoraCampo(t))
  }

  const periodoActual = periodo ?? (pasada(12 * 60 - 1) ? PM : AM)
  const h12Actual = h12 ?? null

  const opcionesPeriodo: OpcionColumna[] = [
    { valor: AM, texto: 'a. m.', deshabilitada: pasada(12 * 60 - 1), motivo: motivoPasada },
    { valor: PM, texto: 'p. m.', deshabilitada: pasada(24 * 60 - 1), motivo: motivoPasada },
  ]
  const opcionesHora: OpcionColumna[] = HORAS_12.map((h) => ({
    valor: h,
    texto: String(h),
    deshabilitada: pasada(totalDe(h, 59, periodoActual)),
    motivo: motivoPasada,
  }))
  const opcionesMinuto: OpcionColumna[] = MINUTOS.map((m) => ({
    valor: m,
    texto: String(m).padStart(2, '0'),
    deshabilitada: h12Actual !== null && pasada(totalDe(h12Actual, m, periodoActual)),
    motivo: motivoPasada,
  }))

  const elegirPeriodo = (p: number) => {
    const inicio = p === PM ? 12 * 60 : 0
    const candidato = h12 !== null && minuto !== null ? totalDe(h12, minuto, p) : null
    elegir(candidato !== null && !pasada(candidato) ? candidato : primeraValida(inicio, inicio + 12 * 60 - 1))
  }
  const elegirHora = (h: number) => {
    const inicio = totalDe(h, 0, periodoActual)
    const candidato = totalDe(h, minuto ?? 0, periodoActual)
    elegir(!pasada(candidato) ? candidato : primeraValida(inicio, inicio + 59))
  }
  const elegirMinuto = (m: number) => {
    const primera = primeraValida(periodoActual === PM ? 12 * 60 : 0, 24 * 60 - 1) ?? 0
    const h = h12 ?? (Math.floor(primera / 60) % 12 || 12)
    const candidato = totalDe(h, m, periodoActual)
    if (!pasada(candidato)) elegir(candidato)
  }

  return (
    <div ref={contenedorRef} className="relative">
      <button
        ref={botonRef}
        id={id}
        type="button"
        aria-label={`Hora de salida: ${total === null ? 'sin elegir' : horaLegible(total)}`}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls={abierto ? panelId : undefined}
        aria-describedby={describedBy}
        aria-invalid={conError || undefined}
        onClick={() => (abierto ? cerrar(false) : setAbierto(true))}
        className={`flex h-12 w-full items-center justify-between gap-2 rounded-campo border bg-white px-3.5 text-left text-[15px] transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-4 ${
          conError ? 'border-rojo focus-visible:ring-rojo/15' : abierto ? 'border-azul ring-4 ring-azul/15' : 'border-borde hover:border-gris-claro focus-visible:border-azul focus-visible:ring-azul/15'
        }`}
      >
        <span className={total === null ? 'text-gris-claro' : 'font-semibold text-oscuro'}>
          {total === null ? 'Elige la hora' : horaLegible(total)}
        </span>
        <Icono nombre="reloj" tamano={18} className="shrink-0 text-gris" />
      </button>

      {abierto && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Elegir hora de salida"
          className="aparecer absolute top-full left-0 z-30 mt-2 w-[min(320px,calc(100vw-48px))] rounded-tarjeta border border-borde bg-white p-3 shadow-flotante"
        >
          {hastaBloqueada !== null && (
            <p className="mb-2 px-1 text-xs text-gris">Las horas hasta las {horaLegible(hastaBloqueada)} ya pasaron.</p>
          )}
          <div className="flex gap-2">
            <ColumnaHora etiqueta="Hora" opciones={opcionesHora} seleccionado={h12} onElegir={elegirHora} enfocarAlAbrir />
            <ColumnaHora etiqueta="Minutos" opciones={opcionesMinuto} seleccionado={minuto} onElegir={elegirMinuto} />
            <ColumnaHora etiqueta="a. m./p. m." opciones={opcionesPeriodo} seleccionado={periodo} onElegir={elegirPeriodo} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-borde pt-3">
            <span className="text-sm font-bold text-oscuro" aria-live="polite">
              {total === null ? 'Sin hora elegida' : horaLegible(total)}
            </span>
            <button
              type="button"
              onClick={() => cerrar(true)}
              className="rounded-campo bg-azul px-4 py-2 text-sm font-bold text-white transition-colors duration-150 hover:bg-[#1e40af] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-azul"
            >
              Listo
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
