import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icono, type NombreIcono } from '@/components/Icono'

export interface AccionMenu {
  texto: string
  icono: NombreIcono
  onElegir: () => void
  peligro?: boolean
}

interface MenuAccionesProps {
  /** Nombre accesible del botón "⋯", p. ej. "Acciones del bus N.º 214" */
  etiqueta: string
  acciones: AccionMenu[]
  /** Mientras se procesa una acción de la fila: el botón queda deshabilitado y el menú no abre */
  ocupado?: boolean
}

/** Ancho del menú (w-64) y separación con el botón, en px */
const ANCHO_MENU = 256
const SEPARACION = 6
const MARGEN = 8

interface Posicion {
  top: number
  left: number
  /** Se abre hacia arriba si no cabe debajo del botón */
  haciaArriba: boolean
}

/**
 * Botón "⋯" con un menú desplegable. El menú se dibuja en document.body (portal) con
 * position: fixed, así no queda atrapado ni estira la tabla con overflow.
 * Se abre hacia arriba si no cabe debajo; se cierra con Esc, clic afuera, scroll o al
 * cambiar el tamaño de la ventana. Sin acciones no se muestra.
 */
export function MenuAcciones({ etiqueta, acciones, ocupado = false }: MenuAccionesProps) {
  const [abierto, setAbierto] = useState(false)
  const [posicion, setPosicion] = useState<Posicion | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()

  const cerrar = (devolverFoco: boolean) => {
    setAbierto(false)
    setPosicion(null)
    if (devolverFoco) boton.current?.focus()
  }

  // Posición calculada desde el botón, cuando el menú ya está en el DOM (para conocer su alto).
  useLayoutEffect(() => {
    if (!abierto || !boton.current || !menu.current) return
    const r = boton.current.getBoundingClientRect()
    const alto = menu.current.offsetHeight
    const cabeAbajo = r.bottom + SEPARACION + alto <= window.innerHeight - MARGEN
    const cabeArriba = r.top - SEPARACION - alto >= MARGEN
    const haciaArriba = !cabeAbajo && cabeArriba
    const left = Math.min(Math.max(MARGEN, r.right - ANCHO_MENU), window.innerWidth - ANCHO_MENU - MARGEN)
    setPosicion({ top: haciaArriba ? r.top - SEPARACION - alto : r.bottom + SEPARACION, left, haciaArriba })
  }, [abierto])

  // Foco en el primer ítem cuando el menú ya está ubicado.
  useEffect(() => {
    if (posicion) menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
  }, [posicion])

  useEffect(() => {
    if (!abierto) return
    const alClic = (e: MouseEvent) => {
      const objetivo = e.target as Node
      if (!menu.current?.contains(objetivo) && !boton.current?.contains(objetivo)) {
        setAbierto(false)
        setPosicion(null)
      }
    }
    const alTecla = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false)
        setPosicion(null)
        boton.current?.focus()
      }
    }
    // Cualquier scroll (página o tabla) o cambio de tamaño dejaría el menú desubicado: se cierra.
    const alMover = (e: Event) => {
      if (e.type === 'scroll' && menu.current?.contains(e.target as Node)) return
      setAbierto(false)
      setPosicion(null)
    }
    document.addEventListener('mousedown', alClic)
    document.addEventListener('keydown', alTecla)
    window.addEventListener('scroll', alMover, true)
    window.addEventListener('resize', alMover)
    return () => {
      document.removeEventListener('mousedown', alClic)
      document.removeEventListener('keydown', alTecla)
      window.removeEventListener('scroll', alMover, true)
      window.removeEventListener('resize', alMover)
    }
  }, [abierto])

  if (acciones.length === 0) return null

  const moverFoco = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])]
    if (items.length === 0) return
    const actual = items.indexOf(document.activeElement as HTMLButtonElement)
    let siguiente: number | null = null
    if (e.key === 'ArrowDown') siguiente = (actual + 1) % items.length
    else if (e.key === 'ArrowUp') siguiente = (actual - 1 + items.length) % items.length
    else if (e.key === 'Home') siguiente = 0
    else if (e.key === 'End') siguiente = items.length - 1
    else if (e.key === 'Tab') {
      // Tab sale del menú: se cierra y el foco sigue desde el botón.
      e.preventDefault()
      cerrar(true)
      return
    }
    if (siguiente !== null) {
      e.preventDefault()
      items[siguiente].focus()
    }
  }

  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        aria-busy={ocupado || undefined}
        disabled={ocupado}
        onClick={() => (abierto ? cerrar(false) : setAbierto(true))}
        className="inline-flex size-9 items-center justify-center rounded-campo border border-borde bg-white text-oscuro transition-colors duration-200 hover:bg-fondo disabled:cursor-wait disabled:opacity-50 disabled:hover:bg-white motion-reduce:transition-none"
      >
        {ocupado ? (
          <span className="size-4 animate-spin rounded-full border-2 border-borde border-t-azul motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <Icono nombre="puntos" tamano={20} strokeWidth={3} />
        )}
      </button>
      {abierto &&
        createPortal(
          <div
            ref={menu}
            id={id}
            role="menu"
            aria-label={etiqueta}
            onKeyDown={moverFoco}
            // z-40: por encima de la barra fija (z-30) y por debajo de modales y paneles (z-50).
            className={`fixed z-40 w-64 rounded-campo border border-borde bg-white p-1.5 text-left shadow-flotante ${
              posicion ? 'aparecer' : 'invisible'
            }`}
            style={{ top: posicion?.top ?? 0, left: posicion?.left ?? 0 }}
          >
            {acciones.map((a) => (
              <button
                key={a.texto}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  cerrar(true)
                  a.onElegir()
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none ${
                  a.peligro ? 'text-rojo hover:bg-rojo-claro focus-visible:bg-rojo-claro' : 'text-oscuro hover:bg-fondo focus-visible:bg-fondo'
                }`}
              >
                <Icono nombre={a.icono} tamano={16} />
                <span className="flex-1">{a.texto}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
