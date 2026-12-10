import { Outlet, ScrollRestoration } from 'react-router'
import { Toasts } from '../Toasts'
import { useFadePagina } from './useFadePagina'
import { Encabezado } from './Encabezado'
import { MenuAdmin } from './MenuAdmin'

/**
 * Diseño del panel admin: barra superior fija + menú fijo debajo de ella. Solo se desplaza el contenido.
 * Desde 1024 px el menú es una columna lateral; en pantallas pequeñas, una fila de pestañas.
 */
export function DisenoAdmin() {
  const main = useFadePagina<HTMLElement>()
  return (
    <div className="flex min-h-screen flex-col">
      <ScrollRestoration />
      <Encabezado anchoCompleto />
      <div className="flex flex-1 flex-col lg:flex-row">
        <MenuAdmin />
        <main ref={main} className="min-w-0 flex-1 px-6 py-9 lg:px-[38px]">
          <Outlet />
        </main>
        <Toasts />
      </div>
    </div>
  )
}
