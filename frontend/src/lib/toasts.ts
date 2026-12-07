/**
 * Avisos breves (toasts) sin estado global de Zustand: un emisor mínimo
 * que lee `components/Toasts.tsx` con useSyncExternalStore.
 */
export type TonoToast = 'exito' | 'info'

export interface Toast {
  id: number
  mensaje: string
  tono: TonoToast
}

const DURACION_MS = 3500

let toasts: Toast[] = []
let siguienteId = 1
const oyentes = new Set<() => void>()
const avisados = new Set<string>()

const notificar = () => oyentes.forEach((o) => o())

export function emitirToast(mensaje: string, tono: TonoToast = 'exito') {
  const id = siguienteId++
  toasts = [...toasts.slice(-2), { id, mensaje, tono }]
  notificar()
  window.setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id)
    notificar()
  }, DURACION_MS)
}

/** Igual que emitirToast, pero una sola vez por clave (evita repetirlo en StrictMode o al volver). */
export function emitirToastUnaVez(clave: string, mensaje: string, tono: TonoToast = 'exito') {
  if (avisados.has(clave)) return
  avisados.add(clave)
  emitirToast(mensaje, tono)
}

export function suscribirToasts(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

export function leerToasts() {
  return toasts
}
