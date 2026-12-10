import { Navigate, Outlet, useLocation } from 'react-router'
import { CargandoPagina } from '@/components/CargandoPagina'
import { useEstaAutenticado, useSesionStore } from '@/store/sesionStore'
import { destinoTrasIngresar } from './destinoTrasIngresar'

/** Ingresar y Crear cuenta no tienen sentido con la sesión iniciada. */
export function SoloInvitados() {
  const autenticado = useEstaAutenticado()
  const usuario = useSesionStore((s) => s.usuario)
  const verificada = useSesionStore((s) => s.verificada)
  const location = useLocation()

  if (autenticado && !verificada) return <CargandoPagina />
  if (autenticado && usuario) return <Navigate to={destinoTrasIngresar(location, usuario)} replace />
  return <Outlet />
}
