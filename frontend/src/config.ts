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

/**
 * Acciones del panel admin que dependen de endpoints que el backend real aún no tiene
 * (ver "Propuesta Admin v2" en docs/api.md). Con mocks están todas activas; con el backend real,
 * apagadas: la interfaz no las muestra y nunca llama a esos endpoints.
 * Cuando backend implemente una, basta con cambiarla aquí a `true`.
 */
export const capacidadesAdmin = {
  /** POST /admin/viajes/:id/cancelar */
  cancelarViaje: config.usarMocks,
  /** PATCH /admin/buses/:id/estado */
  estadoBus: config.usarMocks,
  /** DELETE /admin/buses/:id */
  eliminarBus: config.usarMocks,
  /** PUT /admin/conductores/:id */
  editarConductor: config.usarMocks,
  /** PATCH /admin/conductores/:id/estado */
  estadoConductor: config.usarMocks,
  /** DELETE /admin/conductores/:id */
  eliminarConductor: config.usarMocks,
  /** Cédula repetida (409 CONDUCTOR_DUPLICADO): hoy solo la validan los mocks */
  validarDocumentoConductor: config.usarMocks,
} as const
