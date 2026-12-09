import type { ErrorApi } from '@/types'

/** Contenido del modal que explica por qué no se pudo cambiar el estado de un bus o un conductor. */
export interface ContenidoErrorEstado {
  titulo: string
  texto: string
  /** Muestra el botón "Ver sus viajes" (lleva a /admin/viajes). */
  verViajes: boolean
}

const ESPERAR_VIAJE = 'Espera a que termine el viaje para cambiar su estado.'
const TITULO_GENERICO = 'No se pudo cambiar el estado'

/** 409 (u otro error) al cambiar el estado de un bus. */
export function errorEstadoBus(
  error: Pick<ErrorApi, 'codigo' | 'mensaje'>,
  numero: string,
  estado: 'disponible' | 'mantenimiento' | 'inactivo',
): ContenidoErrorEstado {
  if (error.codigo === 'BUS_CON_VIAJES_PROGRAMADOS') {
    const accion = estado === 'mantenimiento' ? 'poner en mantenimiento' : 'inactivar'
    return {
      titulo: `No se puede ${accion} el bus N.º ${numero}`,
      texto: 'Tiene viajes programados. Podrás cambiar su estado cuando esos viajes terminen o los reasignes a otro bus.',
      verViajes: true,
    }
  }
  if (error.codigo === 'BUS_EN_RUTA') {
    return { titulo: `El bus N.º ${numero} está en ruta ahora`, texto: ESPERAR_VIAJE, verViajes: false }
  }
  return { titulo: TITULO_GENERICO, texto: error.mensaje, verViajes: false }
}

/** 409 (u otro error) al cambiar el estado de un conductor. */
export function errorEstadoConductor(error: Pick<ErrorApi, 'codigo' | 'mensaje'>, nombre: string): ContenidoErrorEstado {
  if (error.codigo === 'CONDUCTOR_CON_VIAJES_PROGRAMADOS') {
    return {
      titulo: `No se puede inactivar a ${nombre}`,
      texto:
        'Tiene viajes programados. Podrás cambiar su estado cuando esos viajes terminen o los reasignes a otro conductor.',
      verViajes: true,
    }
  }
  if (error.codigo === 'CONDUCTOR_EN_RUTA') {
    return { titulo: `${nombre} está en ruta ahora`, texto: ESPERAR_VIAJE, verViajes: false }
  }
  return { titulo: TITULO_GENERICO, texto: error.mensaje, verViajes: false }
}
