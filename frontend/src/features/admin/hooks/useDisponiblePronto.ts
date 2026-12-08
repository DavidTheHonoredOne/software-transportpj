import { useSyncExternalStore } from 'react'
import { leerErrorApi } from '@/api/client'

/**
 * Acciones de la propuesta Admin v2 que el backend real aún no tiene.
 * Si un endpoint nuevo responde 404/405/501, la acción se marca aquí: la interfaz oculta su
 * botón en todas las filas y muestra un solo aviso arriba de la tabla. Las pantallas NO llaman
 * a estos endpoints al cargar: solo al hacer clic.
 */
export type AccionV2 =
  | 'cancelarViaje'
  | 'estadoBus'
  | 'eliminarBus'
  | 'editarConductor'
  | 'estadoConductor'
  | 'eliminarConductor'

/** Nombre de cada acción para el aviso "… estará disponible cuando el servidor lo habilite." */
export const NOMBRE_ACCION: Record<AccionV2, string> = {
  cancelarViaje: 'Cancelar viajes',
  estadoBus: 'Cambiar el estado de los buses',
  eliminarBus: 'Eliminar buses',
  editarConductor: 'Editar conductores',
  estadoConductor: 'Activar o desactivar conductores',
  eliminarConductor: 'Eliminar conductores',
}

let noDisponibles = new Set<AccionV2>()
const oyentes = new Set<() => void>()

export function esEndpointInexistente(error: unknown): boolean {
  const { estado } = leerErrorApi(error)
  return estado === 404 || estado === 405 || estado === 501
}

/** Si el error indica que el endpoint no existe, marca la acción y devuelve true. */
export function marcarSiNoExiste(accion: AccionV2, error: unknown): boolean {
  if (!esEndpointInexistente(error)) return false
  noDisponibles = new Set(noDisponibles).add(accion)
  oyentes.forEach((o) => o())
  return true
}

const suscribir = (o: () => void) => {
  oyentes.add(o)
  return () => {
    oyentes.delete(o)
  }
}

/** Conjunto de acciones que el backend todavía no tiene. */
export function useAccionesNoDisponibles(): ReadonlySet<AccionV2> {
  return useSyncExternalStore(suscribir, () => noDisponibles, () => noDisponibles)
}
