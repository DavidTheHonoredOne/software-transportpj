import { Outlet, ScrollRestoration } from 'react-router'
import { Encabezado } from './Encabezado'
import { MenuAdmin } from './MenuAdmin'

/** Diseño del panel admin: encabezado a todo lo ancho + menú lateral. */
export function DisenoAdmin() {
  return (
    <div className="flex min-h-screen flex-col">
      <ScrollRestoration />
      <Encabezado anchoCompleto />
      <div className="flex flex-1">
        <MenuAdmin />
        <main className="min-w-0 flex-1 px-6 py-9 lg:px-[38px]">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
