import { useEffect, useId, useRef, useState } from 'react'
import { NavLink } from 'react-router'
import { iniciales } from '@/lib/formato'
import type { Usuario } from '@/types'
import { BotonEnlace } from '../BotonEnlace'
import { Icono } from '../Icono'

interface MenuMovilProps {
  oscuro: boolean
  usuario: Usuario | null
  onSalir: () => void
}

/**
 * Menú del encabezado en pantallas pequeñas (menos de 768 px): botón de hamburguesa que despliega
 * los mismos enlaces debajo de la barra. En pantallas grandes no se muestra (el encabezado tiene su nav).
 * Se cierra al elegir una opción, con Escape o al tocar fuera.
 */
export function MenuMovil({ oscuro, usuario, onSalir }: MenuMovilProps) {
  const [abierto, setAbierto] = useState(false)
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!abierto) return
    const alTocar = (e: MouseEvent | TouchEvent) => {
      if (!contenedor.current?.contains(e.target as Node)) setAbierto(false)
    }
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false)
        boton.current?.focus()
      }
    }
    document.addEventListener('mousedown', alTocar)
    document.addEventListener('touchstart', alTocar)
    document.addEventListener('keydown', alTeclear)
    return () => {
      document.removeEventListener('mousedown', alTocar)
      document.removeEventListener('touchstart', alTocar)
      document.removeEventListener('keydown', alTeclear)
    }
  }, [abierto])

  const cerrar = () => setAbierto(false)

  const claseEnlace = ({ isActive }: { isActive: boolean }) =>
    `flex h-12 items-center rounded-campo px-3 text-[15px] font-semibold transition-colors duration-150 motion-reduce:transition-none ${
      oscuro
        ? isActive
          ? 'bg-white/10 text-white'
          : 'text-[#d0d5dd] hover:bg-white/5 hover:text-white'
        : isActive
          ? 'bg-azul-claro text-azul'
          : 'text-gris hover:bg-fondo hover:text-oscuro'
    }`

  return (
    <div ref={contenedor} className="md:hidden">
      <button
        ref={boton}
        type="button"
        aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={abierto}
        aria-controls={abierto ? panelId : undefined}
        onClick={() => setAbierto((a) => !a)}
        className={`flex size-10 items-center justify-center rounded-campo transition-colors duration-150 motion-reduce:transition-none ${
          oscuro ? 'text-white hover:bg-white/10' : 'text-oscuro hover:bg-fondo'
        }`}
      >
        <Icono nombre={abierto ? 'x' : 'menu'} tamano={22} />
      </button>

      {abierto && (
        <div
          id={panelId}
          className={`aparecer absolute inset-x-0 top-full max-h-[calc(100dvh-var(--alto-barra))] overflow-y-auto border-t px-4 pt-2 pb-4 shadow-flotante ${
            oscuro ? 'border-white/10 bg-oscuro' : 'border-borde bg-white'
          }`}
        >
          <nav aria-label="Principal" className="flex flex-col gap-1">
            <NavLink to="/" end className={claseEnlace} onClick={cerrar}>
              Buscar viajes
            </NavLink>
            {usuario ? (
              <>
                <NavLink to="/mis-tiquetes" className={claseEnlace} onClick={cerrar}>
                  Mis tiquetes
                </NavLink>
                {usuario.rol === 'admin' && (
                  <NavLink to="/admin" className={claseEnlace} onClick={cerrar}>
                    Administración
                  </NavLink>
                )}
              </>
            ) : (
              <NavLink to="/ingresar" className={claseEnlace} onClick={cerrar}>
                Ingresar
              </NavLink>
            )}
          </nav>

          <div className={`mt-3 border-t pt-3 ${oscuro ? 'border-white/10' : 'border-borde'}`}>
            {usuario ? (
              <div className="flex items-center gap-3 px-3">
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    oscuro ? 'bg-white/10 text-white' : 'bg-azul-claro text-azul'
                  }`}
                  aria-hidden="true"
                >
                  {iniciales(usuario.nombres, usuario.apellidos)}
                </span>
                <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${oscuro ? 'text-white' : 'text-oscuro'}`}>
                  {usuario.nombres} {usuario.apellidos}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    cerrar()
                    onSalir()
                  }}
                  className={`text-[15px] font-medium transition-colors ${oscuro ? 'text-[#d0d5dd] hover:text-white' : 'text-gris hover:text-oscuro'}`}
                >
                  Salir
                </button>
              </div>
            ) : (
              <BotonEnlace
                to="/registro"
                anchoCompleto
                variante={oscuro ? 'secundario' : 'primario'}
                className={oscuro ? 'border-white' : ''}
                onClick={cerrar}
              >
                Crear cuenta
              </BotonEnlace>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
