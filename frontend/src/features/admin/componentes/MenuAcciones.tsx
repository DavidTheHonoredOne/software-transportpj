import { useEffect, useId, useRef, useState } from 'react'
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
}

/**
 * Botón "⋯" con un menú desplegable. Se cierra con Escape, al elegir o al hacer clic afuera.
 * Sin acciones no se muestra (la página quita las que el servidor aún no tiene).
 */
export function MenuAcciones({ etiqueta, acciones }: MenuAccionesProps) {
  const [abierto, setAbierto] = useState(false)
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const id = useId()

  useEffect(() => {
    if (!abierto) return
    const alClic = (e: MouseEvent) => {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false)
    }
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false)
        boton.current?.focus()
      }
    }
    document.addEventListener('mousedown', alClic)
    document.addEventListener('keydown', alTecla)
    contenedor.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    return () => {
      document.removeEventListener('mousedown', alClic)
      document.removeEventListener('keydown', alTecla)
    }
  }, [abierto])

  if (acciones.length === 0) return null

  return (
    <div ref={contenedor} className="relative inline-block">
      <button
        ref={boton}
        type="button"
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        onClick={() => setAbierto((a) => !a)}
        className="flex size-9 items-center justify-center rounded-campo border border-borde bg-white text-oscuro transition-colors duration-200 hover:bg-fondo"
      >
        <Icono nombre="puntos" tamano={20} strokeWidth={3} />
      </button>
      {abierto && (
        <div
          id={id}
          role="menu"
          aria-label={etiqueta}
          className="aparecer absolute top-full right-0 z-20 mt-1.5 w-64 rounded-campo border border-borde bg-white p-1.5 text-left shadow-flotante"
        >
          {acciones.map((a) => (
            <button
              key={a.texto}
              type="button"
              role="menuitem"
              onClick={() => {
                setAbierto(false)
                a.onElegir()
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors duration-200 ${
                a.peligro ? 'text-rojo hover:bg-rojo-claro' : 'text-oscuro hover:bg-fondo'
              }`}
            >
              <Icono nombre={a.icono} tamano={16} />
              <span className="flex-1">{a.texto}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
