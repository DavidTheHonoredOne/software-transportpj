import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface ModalProps {
  abierto: boolean
  onCerrar: () => void
  titulo: string
  children: ReactNode
  /** Bloquea el cierre con Escape o clic afuera (p. ej. mientras se envía). */
  bloqueado?: boolean
  /** Ilustración sobre el título; con ella el contenido va centrado. */
  ilustracion?: ReactNode
}

export function Modal({ abierto, onCerrar, titulo, children, bloqueado = false, ilustracion }: ModalProps) {
  const panel = useRef<HTMLDivElement>(null)
  // onCerrar suele llegar como función nueva en cada render. Si el efecto dependiera de ella,
  // se limpiaría y volvería a correr con cada letra, devolviendo el foco al panel (bug del admin).
  const cerrarRef = useRef(onCerrar)
  const bloqueadoRef = useRef(bloqueado)
  useLayoutEffect(() => {
    cerrarRef.current = onCerrar
    bloqueadoRef.current = bloqueado
  })

  useEffect(() => {
    if (!abierto) return
    const anterior = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !bloqueadoRef.current) cerrarRef.current()
    }
    document.addEventListener('keydown', alPresionar)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alPresionar)
      document.body.style.overflow = ''
      anterior?.focus()
    }
  }, [abierto])

  if (!abierto) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-oscuro/55 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !bloqueado) onCerrar()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-titulo"
        tabIndex={-1}
        className={`w-full max-w-[542px] rounded-[24px] bg-white p-7 shadow-flotante focus:outline-none ${
          ilustracion ? 'text-center' : ''
        }`}
      >
        {ilustracion && <div className="mb-5 flex justify-center">{ilustracion}</div>}
        <h2 id="modal-titulo" className="text-2xl font-bold text-oscuro">
          {titulo}
        </h2>
        {children}
      </div>
    </div>,
    document.body,
  )
}
