import { NavLink } from 'react-router'
import { Icono, type NombreIcono } from '../Icono'

const opciones: { a: string; texto: string; icono: NombreIcono; exacta?: boolean }[] = [
  { a: '/admin/rutas', texto: 'Rutas', icono: 'ruta' },
  // "Viajes" solo se marca en la lista: /admin/viajes/programar tiene su propia opción.
  { a: '/admin/viajes', texto: 'Viajes', icono: 'lista', exacta: true },
  { a: '/admin/viajes/programar', texto: 'Programar viaje', icono: 'calendario' },
  { a: '/admin/buses', texto: 'Buses', icono: 'bus' },
  { a: '/admin/conductores', texto: 'Conductores', icono: 'usuario' },
]

/**
 * Menú oscuro del panel de administración, fijo debajo de la barra superior (sticky, z-20).
 * Desde 1024 px: columna lateral del alto de la pantalla, con scroll propio si no cabe.
 * En pantallas pequeñas: fila de pestañas horizontal con scroll horizontal.
 */
export function MenuAdmin() {
  return (
    <aside
      className={[
        'no-imprimir sticky top-(--alto-barra) z-20 shrink-0 bg-oscuro',
        'overflow-x-auto px-4 py-2.5 shadow-[inset_0_-1px_0_rgb(255_255_255/0.1)] [scrollbar-width:thin]',
        'lg:h-[calc(100dvh-var(--alto-barra))] lg:w-[232px] lg:self-start lg:overflow-x-hidden lg:overflow-y-auto lg:px-[15px] lg:py-7 lg:shadow-none',
      ].join(' ')}
    >
      <p className="mb-4 hidden px-2.5 text-xs font-bold tracking-[0.12em] text-gris-claro lg:block">ADMINISTRACIÓN</p>
      <nav aria-label="Administración" className="flex gap-2 lg:flex-col">
        {opciones.map((o) => (
          <NavLink
            key={o.a}
            to={o.a}
            end={o.exacta}
            className={({ isActive }) =>
              `flex h-10 shrink-0 items-center gap-2 rounded-campo px-3 text-sm font-semibold whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none lg:h-11 lg:gap-3 lg:px-2.5 lg:text-[15px] ${
                isActive ? 'bg-azul text-white' : 'text-[#d0d5dd] hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <Icono nombre={o.icono} tamano={18} />
            {o.texto}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
