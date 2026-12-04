import dayjs from 'dayjs'
import type { DatosDb } from './modelo'
import { crearSemilla } from './semilla'

const CLAVE = 'kamino.mocks.db'
const VERSION = 3

interface Guardado {
  version: number
  datos: DatosDb
}

function cargar(): DatosDb {
  try {
    const texto = localStorage.getItem(CLAVE)
    if (texto) {
      const guardado = JSON.parse(texto) as Guardado
      // La semilla usa fechas relativas a hoy: si es de otro día se regenera para que los datos sigan vigentes.
      if (guardado.version === VERSION && guardado.datos.generadaEl === dayjs().format('YYYY-MM-DD')) {
        return guardado.datos
      }
    }
  } catch {
    // Datos dañados: se regeneran abajo.
  }
  const datos = crearSemilla()
  persistir(datos)
  return datos
}

function persistir(datos: DatosDb) {
  localStorage.setItem(CLAVE, JSON.stringify({ version: VERSION, datos } satisfies Guardado))
}

/** "Base de datos" en memoria. Se guarda en localStorage para no perder datos al recargar. */
export const db: DatosDb = cargar()

/** Llamar después de cada escritura. */
export function guardar() {
  persistir(db)
}

/** Vuelve a la semilla inicial. */
export function reiniciarDb() {
  localStorage.removeItem(CLAVE)
  Object.assign(db, crearSemilla())
  guardar()
}
