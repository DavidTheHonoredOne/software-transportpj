import { create } from 'zustand'
import { queryClient } from '@/api/queryClient'
import { limpiarContextoPagoPendiente } from '@/lib/pagoPendienteStorage'
import { useCompraStore } from './compraStore'
import type { SesionRespuesta, Usuario } from '@/types'

const CLAVE = 'kamino.sesion'

interface SesionGuardada {
  token: string
  usuario: Usuario
}

export function esRutaProtegida(pathname: string): boolean {
  return (
    pathname === '/compra' ||
    pathname.startsWith('/compra/') ||
    pathname === '/pago/respuesta' ||
    pathname.startsWith('/pago/respuesta/') ||
    pathname === '/mis-tiquetes' ||
    pathname.startsWith('/mis-tiquetes/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  )
}

function esTipoDocumentoValido(valor: unknown): valor is Usuario['tipoDocumento'] {
  return valor === 'CC' || valor === 'CE' || valor === 'TI' || valor === 'PA'
}

function esUsuarioValido(valor: unknown): valor is Usuario {
  if (typeof valor !== 'object' || valor === null) return false
  const u = valor as Record<string, unknown>
  return (
    typeof u.id === 'string' &&
    u.id.length > 0 &&
    typeof u.nombres === 'string' &&
    typeof u.apellidos === 'string' &&
    typeof u.correo === 'string' &&
    esTipoDocumentoValido(u.tipoDocumento) &&
    typeof u.numeroDocumento === 'string' &&
    typeof u.celular === 'string' &&
    (u.rol === 'cliente' || u.rol === 'admin')
  )
}

function leerSesionGuardada(): SesionGuardada | null {
  const texto: string | null = localStorage.getItem(CLAVE) ?? sessionStorage.getItem(CLAVE)
  if (texto === null || texto.trim().length === 0) return null
  try {
    const parsed: unknown = JSON.parse(texto)
    if (typeof parsed === 'object' && parsed !== null) {
      const registro = parsed as Record<string, unknown>
      const token: unknown = registro.token
      const usuario: unknown = registro.usuario
      if (typeof token === 'string' && token.trim().length > 0 && esUsuarioValido(usuario)) {
        return { token, usuario }
      }
    }
    borrarSesionGuardada()
    return null
  } catch {
    borrarSesionGuardada()
    return null
  }
}

function borrarSesionGuardada() {
  localStorage.removeItem(CLAVE)
  sessionStorage.removeItem(CLAVE)
}

export interface SesionEstado {
  token: string | null
  usuario: Usuario | null
  /** true cuando no había token inicial o ya se validó contra `/auth/yo`. */
  verificada: boolean
  /** true solo durante la transición inmediata tras pulsar "Salir" desde una ruta protegida. */
  salioVoluntariamente: boolean
  /** Guarda la sesión. Con `recordar` sobrevive al cierre del navegador. */
  iniciar: (sesion: SesionRespuesta, recordar: boolean) => void
  actualizarUsuario: (usuario: Usuario) => void
  marcarVerificada: () => void
  limpiarSalidaVoluntaria: () => void
  /** `voluntario`: el usuario pulsó "Salir"; las guardas lo llevan al inicio y no a login. */
  cerrar: (opciones?: { voluntario?: boolean }) => void
}

const inicial = leerSesionGuardada()

export const useSesionStore = create<SesionEstado>((set, get) => ({
  token: inicial?.token ?? null,
  usuario: inicial?.usuario ?? null,
  verificada: inicial === null,
  salioVoluntariamente: false,

  iniciar: ({ token, usuario }, recordar) => {
    const usuarioPrevio = get().usuario
    limpiarContextoPagoPendiente()
    queryClient.clear()
    if (usuarioPrevio && usuarioPrevio.id !== usuario.id) {
      useCompraStore.getState().limpiar()
    }
    borrarSesionGuardada()
    const almacen = recordar ? localStorage : sessionStorage
    almacen.setItem(CLAVE, JSON.stringify({ token, usuario }))
    set({ token, usuario, verificada: true, salioVoluntariamente: false })
  },

  actualizarUsuario: (usuario) => {
    const { token } = get()
    if (!token) return
    const almacen = localStorage.getItem(CLAVE) ? localStorage : sessionStorage
    almacen.setItem(CLAVE, JSON.stringify({ token, usuario }))
    set({ usuario, verificada: true })
  },

  marcarVerificada: () => set({ verificada: true }),

  limpiarSalidaVoluntaria: () => {
    if (get().salioVoluntariamente) {
      set({ salioVoluntariamente: false })
    }
  },

  cerrar: ({ voluntario = false } = {}) => {
    borrarSesionGuardada()
    limpiarContextoPagoPendiente()
    queryClient.clear()
    useCompraStore.getState().limpiar()
    const enRutaProtegida =
      typeof window !== 'undefined' && esRutaProtegida(window.location.pathname)
    set({
      token: null,
      usuario: null,
      verificada: true,
      salioVoluntariamente: voluntario && enRutaProtegida,
    })
  },
}))

export const useEstaAutenticado = () =>
  useSesionStore((s) => s.token !== null && s.usuario !== null)
export const useEsAdmin = () => useSesionStore((s) => s.usuario?.rol === 'admin')
