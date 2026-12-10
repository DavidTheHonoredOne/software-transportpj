import axios, { AxiosError } from 'axios'
import { config, normalizarApiUrl } from '@/config'
import { useSesionStore } from '@/store/sesionStore'
import type { ErrorApi } from '@/types'

export const api = axios.create({
  baseURL: normalizarApiUrl(config.apiUrl),
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
})

api.interceptors.request.use((peticion) => {
  if (peticion.baseURL) {
    peticion.baseURL = normalizarApiUrl(peticion.baseURL)
  }
  const { token } = useSesionStore.getState()
  if (token) peticion.headers.Authorization = `Bearer ${token}`
  return peticion
})

api.interceptors.response.use(
  (respuesta) => respuesta,
  (error: AxiosError<ErrorApi>) => {
    const url = error.config?.url ?? ''
    const esIntentoIngreso = url.includes('/auth/login') || url.includes('/auth/google')
    // Token vencido o inválido: se cierra la sesión local para que las guardas manden a login.
    if (
      error.response?.status === 401 &&
      !esIntentoIngreso &&
      (error.response.data?.codigo === 'NO_AUTENTICADO' || useSesionStore.getState().token !== null)
    ) {
      useSesionStore.getState().cerrar()
    }
    return Promise.reject(error)
  },
)

/** Convierte cualquier error de Axios en el formato de error del contrato. */
export function leerErrorApi(error: unknown): ErrorApi & { estado?: number } {
  if (axios.isAxiosError<ErrorApi>(error)) {
    const datos = error.response?.data
    if (datos?.codigo) return { ...datos, estado: error.response?.status }
    if (!error.response) {
      return { codigo: 'SIN_CONEXION', mensaje: 'No pudimos conectar con el servidor. Revisa tu conexión.' }
    }
    return {
      codigo: 'ERROR_DESCONOCIDO',
      mensaje: 'Algo salió mal. Intenta de nuevo.',
      estado: error.response.status,
    }
  }
  return { codigo: 'ERROR_DESCONOCIDO', mensaje: 'Algo salió mal. Intenta de nuevo.' }
}
