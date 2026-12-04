/** Variables de entorno ya interpretadas (ver .env.example). */
export const config = {
  usarMocks: import.meta.env.VITE_USE_MOCKS === 'true',
  reservaMinutos: Number(import.meta.env.VITE_RESERVA_MINUTOS) || 10,
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '',
  apiUrl: import.meta.env.VITE_API_URL?.trim() || '/api',
} as const
