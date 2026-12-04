import { useState } from 'react'
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { leerErrorApi } from '@/api/client'

/**
 * Pasa un error de la API al formulario: los `detalles` por campo van a cada campo
 * y el mensaje general queda en `errorGeneral` para mostrarlo arriba.
 */
export function useAplicarErrores<T extends FieldValues>(setError: UseFormSetError<T>, campos: readonly Path<T>[]) {
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)

  const aplicar = (error: unknown) => {
    const { mensaje, detalles } = leerErrorApi(error)
    let asignado = false
    for (const [campo, texto] of Object.entries(detalles ?? {})) {
      if (campos.includes(campo as Path<T>) && typeof texto === 'string') {
        setError(campo as Path<T>, { message: texto }, { shouldFocus: !asignado })
        asignado = true
      }
    }
    setErrorGeneral(asignado ? null : mensaje)
  }

  return { errorGeneral, aplicar, limpiar: () => setErrorGeneral(null) }
}
