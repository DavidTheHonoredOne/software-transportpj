import { Navigate, Outlet, useLocation } from 'react-router'
import { useEstaAutenticado, useSesionStore } from '@/store/sesionStore'

/** Regla 1: solo usuarios registrados compran o cancelan. Sin sesión → login. */
export function RequiereSesion() {
  const autenticado = useEstaAutenticado()
  const salioVoluntariamente = useSesionStore((s) => s.salioVoluntariamente)
  const location = useLocation()
  if (!autenticado) {
    if (salioVoluntariamente) return <Navigate to="/" replace />
    return <Navigate to="/ingresar" replace state={{ desde: location.pathname + location.search }} />
  }
  return <Outlet />
}
