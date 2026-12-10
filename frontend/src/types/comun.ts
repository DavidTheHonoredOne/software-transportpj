/** Cuerpo de toda respuesta de error (ver docs/api.md › Formato de error). */
export interface ErrorApi {
  codigo: string
  mensaje: string
  detalles?: Record<string, unknown>
}
