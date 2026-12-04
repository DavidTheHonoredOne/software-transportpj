import { Navigate, Outlet, useLocation } from 'react-router'
import { useSesionStore } from '@/store/sesionStore'
import { destinoTrasIngresar } from './destinoTrasIngresar'

/** Ingresar y Crear cuenta no tienen sentido con la sesión iniciada. */
export function SoloInvitados() {
  const usuario = useSesionStore((s) => s.usuario)
  const location = useLocation()
  if (usuario) return <Navigate to={destinoTrasIngresar(location.state, usuario)} replace />
  return <Outlet />
}
