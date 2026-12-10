import { useSyncExternalStore } from 'react'

/** Segundos Unix actuales; los componentes que lo usan se actualizan cada segundo. */
function suscribir(avisar: () => void) {
  const id = window.setInterval(avisar, 250)
  return () => window.clearInterval(id)
}

const segundoActual = () => Math.floor(Date.now() / 1000)

export function useAhora(): number {
  return useSyncExternalStore(suscribir, segundoActual)
}
