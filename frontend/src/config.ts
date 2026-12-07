/** Elimina espacios y barras '/' finales sobrantes para evitar rutas como .../api//ciudades. */
export function normalizarApiUrl(valor?: string): string {
  const limpia = (valor ?? '').trim().replace(/\/+$/, '')
  return limpia || '/api'
}

/** Variables de entorno ya interpretadas (ver .env.example). */
export const config = {
  usarMocks: import.meta.env.VITE_USE_MOCKS === 'true',
  reservaMinutos: Number(import.meta.env.VITE_RESERVA_MINUTOS) || 10,
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '',
  apiUrl: normalizarApiUrl(import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL),
} as const
