import { useLocation, useNavigate } from 'react-router'
import { useSesionStore } from '@/store/sesionStore'
import { destinoTrasIngresar } from '@/routes/destinoTrasIngresar'
import type { SesionRespuesta } from '@/types'

/** Guarda la sesión y vuelve a donde el usuario quería ir (p. ej. "Elegir sillas"). */
export function useEntrarConSesion() {
  const iniciar = useSesionStore((s) => s.iniciar)
  const navigate = useNavigate()
  const location = useLocation()

  return (sesion: SesionRespuesta, recordar = false) => {
    iniciar(sesion, recordar)
    // En Ingresar/Crear cuenta la guarda SoloInvitados calcula el mismo destino.
    navigate(destinoTrasIngresar(location.state, sesion.usuario), { replace: true })
  }
}
