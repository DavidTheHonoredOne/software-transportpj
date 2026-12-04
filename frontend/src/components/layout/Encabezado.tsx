import { NavLink, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useSesionStore } from '@/store/sesionStore'
import { iniciales } from '@/lib/formato'
import { Logo } from '../Logo'
import { BotonEnlace } from '../BotonEnlace'
import { Contenedor } from '../Contenedor'

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  [
    'relative flex h-full items-center text-[15px] font-semibold transition-colors',
    'after:absolute after:inset-x-0 after:bottom-3.5 after:h-[3px] after:rounded-full',
    isActive ? 'text-azul after:bg-azul' : 'text-gris hover:text-oscuro after:bg-transparent',
  ].join(' ')

interface EncabezadoProps {
  /** En el panel admin el encabezado ocupa todo el ancho. */
  anchoCompleto?: boolean
}

/** Encabezado común: cambia según haya sesión y según el rol. */
export function Encabezado({ anchoCompleto = false }: EncabezadoProps) {
  const usuario = useSesionStore((s) => s.usuario)
  const cerrarSesion = useSesionStore((s) => s.cerrar)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const salir = () => {
    cerrarSesion({ voluntario: true })
    queryClient.clear()
    navigate('/')
  }

  const contenido = (
    <div className="flex h-[66px] items-center justify-between gap-4">
      <Logo />
      <nav aria-label="Principal" className="flex h-full items-center gap-6">
        <NavLink to="/" end className={claseEnlace}>
          Buscar viajes
        </NavLink>
        {usuario ? (
          <>
            <NavLink to="/mis-tiquetes" className={claseEnlace}>
              Mis tiquetes
            </NavLink>
            {usuario.rol === 'admin' && (
              <NavLink to="/admin" className={claseEnlace}>
                Administración
              </NavLink>
            )}
            <span className="h-9 w-px bg-borde" aria-hidden="true" />
            <div className="flex items-center gap-3">
              <span
                className="flex size-9 items-center justify-center rounded-full bg-azul-claro text-sm font-bold text-azul"
                title={`${usuario.nombres} ${usuario.apellidos}`}
              >
                {iniciales(usuario.nombres, usuario.apellidos)}
              </span>
              <button type="button" onClick={salir} className="text-[15px] font-medium text-gris hover:text-oscuro">
                Salir
              </button>
            </div>
          </>
        ) : (
          <>
            <NavLink to="/ingresar" className={claseEnlace}>
              Ingresar
            </NavLink>
            <BotonEnlace to="/registro" tamano="sm" className="h-10">
              Crear cuenta
            </BotonEnlace>
          </>
        )}
      </nav>
    </div>
  )

  return (
    <header className="no-imprimir sticky top-0 z-30 border-b border-borde bg-white">
      {anchoCompleto ? <div className="px-6 lg:px-[84px]">{contenido}</div> : <Contenedor>{contenido}</Contenedor>}
    </header>
  )
}
