import type { Usuario } from '@/types'

export interface DatosPasajeroPerfil {
  nombre: string
  documento: string
}

const LITERALES_VACIOS = new Set(['undefined', 'null'])

/** Texto utilizable o cadena vacía (descarta null, undefined y literales como "undefined"). */
function texto(valor: unknown): string {
  if (typeof valor !== 'string') return ''
  const limpio = valor.trim()
  return LITERALES_VACIOS.has(limpio.toLowerCase()) ? '' : limpio
}

/** Mapea el usuario autenticado a los campos del formulario del pasajero. */
export function datosPasajeroDesdeUsuario(usuario: Usuario | null | undefined): DatosPasajeroPerfil | null {
  if (!usuario) return null
  const nombre = [texto(usuario.nombres), texto(usuario.apellidos)].filter(Boolean).join(' ')
  const documento = texto(usuario.numeroDocumento)
  if (!nombre && !documento) return null
  return { nombre, documento }
}
