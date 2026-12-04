import { CargandoPagina } from '@/components/CargandoPagina'
import { DisenoAdmin } from '@/components/layout/DisenoAdmin'
import { Encabezado } from '@/components/layout/Encabezado'
import { AccesoDenegado } from '@/features/admin/paginas/AccesoDenegado'
import { useEsAdmin, useEstaAutenticado, useSesionStore } from '@/store/sesionStore'
import { IrAIngresar } from './IrAIngresar'

/** Regla 7: el panel admin solo es accesible para el rol administrador. */
export function RequiereAdmin() {
  const autenticado = useEstaAutenticado()
  const esAdmin = useEsAdmin()
  const verificada = useSesionStore((s) => s.verificada)

  if (!autenticado) return <IrAIngresar />
  if (!verificada) return <CargandoPagina />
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
