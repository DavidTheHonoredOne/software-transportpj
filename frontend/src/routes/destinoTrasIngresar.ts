import type { Usuario } from '@/types'

interface UbicacionConDestino {
  state?: unknown
  search?: string
}

/** Valida que el destino de retorno sea una ruta interna segura y no genere bucles con auth. */
export function esRutaDestinoValida(valor: unknown): valor is string {
  if (typeof valor !== 'string') return false
  const limpia = valor.trim()
  if (!limpia.startsWith('/') || limpia.startsWith('//')) return false
  if (limpia === '/ingresar' || limpia.startsWith('/ingresar?')) return false
  if (limpia === '/registro' || limpia.startsWith('/registro?')) return false
  return true
}

function esUbicacion(valor: unknown): valor is UbicacionConDestino {
  return Boolean(valor && typeof valor === 'object' && ('search' in valor || 'state' in valor))
}

/** Extrae la ruta protegida solicitada desde `location.state.desde` o `?desde=`. */
export function obtenerDesde(origen: unknown): string | null {
  if (esUbicacion(origen)) {
    const desdeState = (origen.state as { desde?: unknown } | null)?.desde
    if (esRutaDestinoValida(desdeState)) return desdeState.trim()
    if (typeof origen.search === 'string' && origen.search.length > 0) {
      const desdeQuery = new URLSearchParams(origen.search).get('desde')
      if (esRutaDestinoValida(desdeQuery)) return desdeQuery.trim()
    }
    return null
  }
  const desdeDirecto = (origen as { desde?: unknown } | null)?.desde
  return esRutaDestinoValida(desdeDirecto) ? desdeDirecto.trim() : null
}

export function rutaAuthConDesde(rutaBase: '/ingresar' | '/registro', desde: string | null): string {
  if (!esRutaDestinoValida(desde)) return rutaBase
  return `${rutaBase}?desde=${encodeURIComponent(desde)}`
}

/** A dónde ir después de ingresar: a la página protegida que se pidió, o al inicio según el rol. */
export function destinoTrasIngresar(origenNavegacion: unknown, usuario: Pick<Usuario, 'rol'> | null): string {
  const desde = obtenerDesde(origenNavegacion)
  if (desde) return desde
  return usuario?.rol === 'admin' ? '/admin' : '/'
}
