import { Outlet } from 'react-router'
import { CargandoPagina } from '@/components/CargandoPagina'
import { useEstaAutenticado, useSesionStore } from '@/store/sesionStore'
import { IrAIngresar } from './IrAIngresar'

/** Regla 1: solo usuarios registrados compran o cancelan. Sin sesión → login. */
export function RequiereSesion() {
  const autenticado = useEstaAutenticado()
  const verificada = useSesionStore((s) => s.verificada)

  if (!autenticado) return <IrAIngresar />
  if (!verificada) return <CargandoPagina />
  return <Outlet />
}
