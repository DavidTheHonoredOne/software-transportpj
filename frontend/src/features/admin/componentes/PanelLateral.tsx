import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icono } from '@/components/Icono'

interface PanelLateralProps {
  abierto: boolean
  titulo: string
  descripcion?: string
  onCerrar: () => void
  /** Bloquea el cierre mientras se guarda */
  bloqueado?: boolean
  children: ReactNode
}

/**
 * Panel a la derecha para crear o editar (Nuevo bus, Nuevo conductor). Aparece solo con
 * opacidad. Como en Modal, onCerrar se guarda en una ref: el efecto no se repite con cada
 * render y el foco se queda en el campo que se está escribiendo.
 */
export function PanelLateral({ abierto, titulo, descripcion, onCerrar, bloqueado = false, children }: PanelLateralProps) {
  const panel = useRef<HTMLDivElement>(null)
  const cerrarRef = useRef(onCerrar)
  const bloqueadoRef = useRef(bloqueado)
  useLayoutEffect(() => {
    cerrarRef.current = onCerrar
    bloqueadoRef.current = bloqueado
  })

  useEffect(() => {
    if (!abierto) return
    const anterior = document.activeElement as HTMLElement | null
    // El primer campo del formulario recibe el foco al abrir.
    const primero = panel.current?.querySelector<HTMLElement>('input, select, textarea')
    ;(primero ?? panel.current)?.focus()
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !bloqueadoRef.current) cerrarRef.current()
    }
    document.addEventListener('keydown', alTecla)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTecla)
      document.body.style.overflow = ''
      anterior?.focus()
    }
  }, [abierto])

  if (!abierto) return null

  return createPortal(
    <div
      className="aparecer fixed inset-0 z-50 flex justify-end bg-oscuro/45"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !bloqueado) onCerrar()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="panel-titulo"
        tabIndex={-1}
        className="flex h-full w-full max-w-[480px] flex-col overflow-y-auto bg-white shadow-flotante focus:outline-none"
      >
        <div className="flex items-start justify-between gap-4 border-b border-borde px-7 py-5">
          <div>
            <h2 id="panel-titulo" className="text-xl font-bold text-oscuro">
              {titulo}
            </h2>
            {descripcion && <p className="mt-0.5 text-sm text-gris">{descripcion}</p>}
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={bloqueado}
            aria-label="Cerrar panel"
            className="flex size-9 shrink-0 items-center justify-center rounded-campo text-gris transition-colors duration-200 hover:bg-fondo hover:text-oscuro"
          >
            <Icono nombre="x" tamano={18} />
          </button>
        </div>
        <div className="flex-1 px-7 py-6">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
