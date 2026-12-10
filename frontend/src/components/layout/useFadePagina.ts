import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

const DURACION_MS = 200

/**
 * Fade de opacidad al cambiar de página, sin volver a montar el contenido.
 * No se aplica en "/" (el buscador debe estar listo desde el primer instante)
 * ni con movimiento reducido.
 */
export function useFadePagina<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const { pathname } = useLocation()

  useEffect(() => {
    const el = ref.current
    if (!el || pathname === '/' || typeof el.animate !== 'function') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const animacion = el.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: DURACION_MS, easing: 'ease-out' })
    return () => animacion.cancel()
  }, [pathname])

  return ref
}
