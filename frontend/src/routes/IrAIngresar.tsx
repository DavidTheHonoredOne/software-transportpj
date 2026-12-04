import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useValidarSesion } from '@/features/auth/hooks/useValidarSesion'
import { esRutaProtegida, useSesionStore } from '@/store/sesionStore'
import { rutaAuthConDesde } from './destinoTrasIngresar'

/** Valida sesión almacenada y limpia la marca temporal de salida voluntaria tras llegar a ruta pública. */
export function RaizSesion() {
  const location = useLocation()
  const salioVoluntariamente = useSesionStore((s) => s.salioVoluntariamente)
  const limpiarSalidaVoluntaria = useSesionStore((s) => s.limpiarSalidaVoluntaria)

  useValidarSesion()

  useEffect(() => {
    if (salioVoluntariamente && !esRutaProtegida(location.pathname)) {
      limpiarSalidaVoluntaria()
    }
  }, [salioVoluntariamente, location.pathname, limpiarSalidaVoluntaria])

  return <Outlet />
}

/** Redirige a `/ingresar` conservando la ruta destino solicitada (o a `/` si acaba de pulsar "Salir"). */
export function IrAIngresar() {
  const salioVoluntariamente = useSesionStore((s) => s.salioVoluntariamente)
  const location = useLocation()

  if (salioVoluntariamente) {
    return <Navigate to="/" replace />
  }

  const desde = location.pathname + location.search
  return <Navigate to={rutaAuthConDesde('/ingresar', desde)} replace state={{ desde }} />
}
