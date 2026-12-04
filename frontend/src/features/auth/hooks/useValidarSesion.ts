import { useEffect } from 'react'
import { authApi } from '@/api/auth'
import { useSesionStore } from '@/store/sesionStore'

/**
 * Valida contra `/auth/yo` cualquier token cargado desde `localStorage`/`sessionStorage`
 * al arrancar la aplicación. Si el token venció o es inválido, el interceptor 401 limpia
 * la sesión para que las guardas redirijan limpiamente a `/ingresar`.
 */
export function useValidarSesion() {
  const token = useSesionStore((s) => s.token)
  const verificada = useSesionStore((s) => s.verificada)
  const actualizarUsuario = useSesionStore((s) => s.actualizarUsuario)
  const marcarVerificada = useSesionStore((s) => s.marcarVerificada)

  useEffect(() => {
    if (!token || verificada) return
    let cancelado = false

    authApi
      .yo()
      .then((usuario) => {
        if (!cancelado) actualizarUsuario(usuario)
      })
      .catch(() => {
        // Si fue 401, client.ts ya ejecutó cerrar(). En fallos de red desbloqueamos la guarda.
        if (!cancelado && useSesionStore.getState().token !== null) {
          marcarVerificada()
        }
      })

    return () => {
      cancelado = true
    }
  }, [token, verificada, actualizarUsuario, marcarVerificada])
}
