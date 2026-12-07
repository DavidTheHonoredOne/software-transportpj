import { useSyncExternalStore } from 'react'
import { leerToasts, suscribirToasts } from '@/lib/toasts'
import { Icono } from './Icono'

/**
 * Pila de toasts abajo a la izquierda. `pointer-events-none`: nunca tapan clics
 * y se van solos. Usa role="status" (no "alert") para no mezclarse con los avisos de error.
 */
export function Toasts() {
  const toasts = useSyncExternalStore(suscribirToasts, leerToasts, leerToasts)

  return (
    <div
      className="no-imprimir pointer-events-none fixed bottom-5 left-5 z-50 flex max-w-[calc(100vw-40px)] flex-col gap-2"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="aparecer flex items-center gap-3 rounded-campo bg-oscuro px-4 py-3 text-sm font-semibold text-white shadow-flotante"
        >
          <span
            className={`flex size-6 shrink-0 items-center justify-center rounded-full ${
              t.tono === 'exito' ? 'bg-[#17b26a]' : 'bg-azul'
            }`}
            aria-hidden="true"
          >
            <Icono nombre={t.tono === 'exito' ? 'check' : 'alerta'} tamano={14} strokeWidth={3} />
          </span>
          {t.mensaje}
        </div>
      ))}
    </div>
  )
}
