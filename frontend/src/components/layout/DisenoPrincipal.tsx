import { Outlet, ScrollRestoration } from 'react-router'
import { Toasts } from '../Toasts'
import { useFadePagina } from './useFadePagina'
import { Encabezado } from './Encabezado'

/** Diseño de las páginas públicas y de cliente: encabezado + contenido. */
export function DisenoPrincipal() {
  const main = useFadePagina<HTMLElement>()
  return (
    <div className="flex min-h-screen flex-col">
      <ScrollRestoration />
      <Encabezado />
      <main ref={main} className="flex-1">
        <Outlet />
      </main>
      <Toasts />
    </div>
  )
}
