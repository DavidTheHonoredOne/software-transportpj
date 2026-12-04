import type { Usuario } from '@/types'

/** A dónde ir después de ingresar: a la página protegida que se pidió, o al inicio según el rol. */
export function destinoTrasIngresar(estadoNavegacion: unknown, usuario: Pick<Usuario, 'rol'> | null): string {
  const desde = (estadoNavegacion as { desde?: string } | null)?.desde
  if (desde) return desde
  return usuario?.rol === 'admin' ? '/admin' : '/'
}
