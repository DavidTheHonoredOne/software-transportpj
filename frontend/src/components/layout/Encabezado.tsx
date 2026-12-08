import { NavLink, useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useSesionStore } from '@/store/sesionStore'
import { iniciales } from '@/lib/formato'
import { Logo } from '../Logo'
import { BotonEnlace } from '../BotonEnlace'
import { Contenedor } from '../Contenedor'
import { MenuMovil } from './MenuMovil'

/** En "/" y en el panel admin el encabezado es oscuro (portada y menú lateral); en el resto, blanco. */
const claseEnlace =
  (oscuro: boolean) =>
  ({ isActive }: { isActive: boolean }) =>
    [
      'relative flex h-full items-center text-[15px] font-semibold transition-colors',
      'after:absolute after:inset-x-0 after:bottom-3.5 after:h-[3px] after:rounded-full',
      oscuro
        ? isActive
          ? 'text-white after:bg-white'
          : 'text-[#d0d5dd] hover:text-white after:bg-transparent'
        : isActive
          ? 'text-azul after:bg-azul'
          : 'text-gris hover:text-oscuro after:bg-transparent',
    ].join(' ')

interface EncabezadoProps {
  /** En el panel admin el encabezado ocupa todo el ancho. */
  anchoCompleto?: boolean
}

/**
 * Encabezado común: cambia según haya sesión y según el rol.
 * Desde 768 px muestra los enlaces en la barra; en pantallas pequeñas, un menú desplegable (MenuMovil).
 */
export function Encabezado({ anchoCompleto = false }: EncabezadoProps) {
  const usuario = useSesionStore((s) => s.usuario)
  const cerrarSesion = useSesionStore((s) => s.cerrar)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const oscuro = pathname === '/' || pathname.startsWith('/admin')
  const enlace = claseEnlace(oscuro)

  const salir = () => {
    cerrarSesion({ voluntario: true })
    queryClient.clear()
    navigate('/')
  }

  const contenido = (
    <div className="flex h-(--alto-barra) items-center justify-between gap-4">
      <Logo tono={oscuro ? 'claro' : 'oscuro'} />
      <nav aria-label="Principal" className="hidden h-full items-center gap-5 md:flex lg:gap-6">
        <NavLink to="/" end className={enlace}>
          Buscar viajes
        </NavLink>
        {usuario ? (
          <>
            <NavLink to="/mis-tiquetes" className={enlace}>
              Mis tiquetes
            </NavLink>
            {usuario.rol === 'admin' && (
              <NavLink to="/admin" className={enlace}>
                Administración
              </NavLink>
            )}
            <span className={`h-9 w-px ${oscuro ? 'bg-white/15' : 'bg-borde'}`} aria-hidden="true" />
            <div className="flex items-center gap-3">
              <span
                className={`flex size-9 items-center justify-center rounded-full text-sm font-bold ${
                  oscuro ? 'bg-white/10 text-white' : 'bg-azul-claro text-azul'
                }`}
                title={`${usuario.nombres} ${usuario.apellidos}`}
              >
                {iniciales(usuario.nombres, usuario.apellidos)}
              </span>
              <button type="button" onClick={salir} className={`text-[15px] font-medium transition-colors ${
                  oscuro ? 'text-[#d0d5dd] hover:text-white' : 'text-gris hover:text-oscuro'
                }`}>
                Salir
              </button>
            </div>
          </>
        ) : (
          <>
            <NavLink to="/ingresar" className={enlace}>
              Ingresar
            </NavLink>
            <BotonEnlace
              to="/registro"
              tamano="sm"
              variante={oscuro ? 'secundario' : 'primario'}
              className={oscuro ? 'h-10 border-white' : 'h-10'}
            >
              Crear cuenta
            </BotonEnlace>
          </>
        )}
      </nav>
      <MenuMovil oscuro={oscuro} usuario={usuario} onSalir={salir} />
    </div>
  )

  return (
    <header
      // Barra fija arriba en todas las páginas (z-30): por encima del contenido y del menú del admin (z-20),
      // por debajo de modales, paneles laterales y toasts (z-50).
      // En el admin el borde es una sombra interior para que la barra mida exactamente --alto-barra.
      className={`no-imprimir sticky top-0 z-30 ${
        oscuro
          ? `bg-oscuro ${anchoCompleto ? 'shadow-[inset_0_-1px_0_rgb(255_255_255/0.1)]' : ''}`
          : 'border-b border-borde bg-white'
      }`}
    >
      {anchoCompleto ? <div className="px-6 lg:px-[84px]">{contenido}</div> : <Contenedor>{contenido}</Contenedor>}
    </header>
  )
}
