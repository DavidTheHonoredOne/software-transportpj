import { Outlet, ScrollRestoration } from 'react-router'
import { Encabezado } from './Encabezado'

/** Diseño de las páginas públicas y de cliente: encabezado + contenido. */
export function DisenoPrincipal() {
  return (
    <div className="flex min-h-screen flex-col">
      <ScrollRestoration />
      <Encabezado />
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
