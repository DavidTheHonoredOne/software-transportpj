import { NavLink } from 'react-router'
import { Icono, type NombreIcono } from '../Icono'

const opciones: { a: string; texto: string; icono: NombreIcono }[] = [
  { a: '/admin/rutas', texto: 'Rutas', icono: 'ruta' },
  { a: '/admin/viajes', texto: 'Programar viajes', icono: 'calendario' },
  { a: '/admin/flota', texto: 'Buses y conductores', icono: 'bus' },
]

/** Menú lateral oscuro del panel de administración. */
export function MenuAdmin() {
  return (
    <aside className="no-imprimir w-[247px] shrink-0 bg-oscuro px-[15px] py-7">
      <p className="mb-4 px-2.5 text-xs font-bold tracking-[0.12em] text-gris-claro">ADMINISTRACIÓN</p>
      <nav aria-label="Administración" className="flex flex-col gap-2">
        {opciones.map((o) => (
          <NavLink
            key={o.a}
            to={o.a}
            className={({ isActive }) =>
              `flex h-11 items-center gap-3 rounded-campo px-2.5 text-[15px] font-semibold transition-colors ${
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
