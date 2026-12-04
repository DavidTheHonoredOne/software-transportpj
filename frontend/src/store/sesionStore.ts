import { create } from 'zustand'
import type { SesionRespuesta, Usuario } from '@/types'

const CLAVE = 'kamino.sesion'

interface SesionGuardada {
  token: string
  usuario: Usuario
}

function leerSesionGuardada(): SesionGuardada | null {
  const texto = localStorage.getItem(CLAVE) ?? sessionStorage.getItem(CLAVE)
  if (!texto) return null
  try {
    return JSON.parse(texto) as SesionGuardada
  } catch {
    return null
  }
}

function borrarSesionGuardada() {
  localStorage.removeItem(CLAVE)
  sessionStorage.removeItem(CLAVE)
}

interface SesionEstado {
  token: string | null
  usuario: Usuario | null
  /** true si la última sesión se cerró con "Salir" (no por token vencido). */
  salioVoluntariamente: boolean
  /** Guarda la sesión. Con `recordar` sobrevive al cierre del navegador. */
  iniciar: (sesion: SesionRespuesta, recordar: boolean) => void
  actualizarUsuario: (usuario: Usuario) => void
  /** `voluntario`: el usuario pulsó "Salir"; las guardas lo llevan al inicio y no a login. */
  cerrar: (opciones?: { voluntario?: boolean }) => void
}

const inicial = leerSesionGuardada()

export const useSesionStore = create<SesionEstado>((set, get) => ({
  token: inicial?.token ?? null,
  usuario: inicial?.usuario ?? null,
  salioVoluntariamente: false,

  iniciar: ({ token, usuario }, recordar) => {
    borrarSesionGuardada()
    const almacen = recordar ? localStorage : sessionStorage
    almacen.setItem(CLAVE, JSON.stringify({ token, usuario }))
    set({ token, usuario, salioVoluntariamente: false })
  },

  actualizarUsuario: (usuario) => {
    const { token } = get()
    if (!token) return
    const almacen = localStorage.getItem(CLAVE) ? localStorage : sessionStorage
    almacen.setItem(CLAVE, JSON.stringify({ token, usuario }))
    set({ usuario })
  },

  cerrar: ({ voluntario = false } = {}) => {
    borrarSesionGuardada()
    set({ token: null, usuario: null, salioVoluntariamente: voluntario })
  },
}))

export const useEstaAutenticado = () => useSesionStore((s) => s.token !== null)
export const useEsAdmin = () => useSesionStore((s) => s.usuario?.rol === 'admin')
