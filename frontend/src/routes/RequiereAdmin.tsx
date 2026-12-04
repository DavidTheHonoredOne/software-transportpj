import { Navigate, useLocation } from 'react-router'
import { useEsAdmin, useEstaAutenticado, useSesionStore } from '@/store/sesionStore'
import { DisenoAdmin } from '@/components/layout/DisenoAdmin'
import { Encabezado } from '@/components/layout/Encabezado'
import { AccesoDenegado } from '@/features/admin/paginas/AccesoDenegado'

/** Regla 7: el panel admin solo es accesible para el rol administrador. */
export function RequiereAdmin() {
  const autenticado = useEstaAutenticado()
  const esAdmin = useEsAdmin()
  const salioVoluntariamente = useSesionStore((s) => s.salioVoluntariamente)
  const location = useLocation()

  if (!autenticado) {
    if (salioVoluntariamente) return <Navigate to="/" replace />
    return <Navigate to="/ingresar" replace state={{ desde: location.pathname }} />
  }
  if (!esAdmin) {
    return (
      <div className="flex min-h-screen flex-col">
        <Encabezado />
        <AccesoDenegado />
      </div>
    )
  }
  return <DisenoAdmin />
}
