import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { formatearSilla } from '@/lib/formato'
import type { DatosPasajeros } from '../esquemas'

interface TarjetaPasajeroProps {
  indice: number
  silla: number
  register: UseFormRegister<DatosPasajeros>
  errores?: FieldErrors<DatosPasajeros>['pasajeros']
}

/** Un formulario de pasajero por cada silla elegida (regla 5). */
export function TarjetaPasajero({ indice, silla, register, errores }: TarjetaPasajeroProps) {
  const error = errores?.[indice]
  const id = `pasajero-${silla}`
  return (
    <fieldset className="rounded-tarjeta border border-borde bg-white p-4">
      <legend className="sr-only">Pasajero de la silla {silla}</legend>
      <div className="flex items-start gap-3">
        <span className="flex size-[50px] shrink-0 flex-col items-center justify-center rounded-campo bg-azul text-white">
          <span className="text-[9px] leading-none font-bold">SILLA</span>
          <span className="text-lg leading-tight font-bold">{formatearSilla(silla)}</span>
        </span>
        <Campo etiqueta="Nombre completo" htmlFor={`${id}-nombre`} error={error?.nombre?.message} className="flex-1">
          <Entrada
            id={`${id}-nombre`}
            placeholder="Como aparece en el documento"
            autoComplete="off"
            conError={!!error?.nombre}
            className="h-[44px]"
            {...register(`pasajeros.${indice}.nombre`)}
          />
        </Campo>
      </div>
      <Campo etiqueta="Documento" htmlFor={`${id}-documento`} error={error?.documento?.message} className="mt-3">
        <Entrada
          id={`${id}-documento`}
          placeholder="N.º de documento"
          inputMode="numeric"
          autoComplete="off"
          conError={!!error?.documento}
          className="h-[44px]"
          {...register(`pasajeros.${indice}.documento`)}
        />
      </Campo>
    </fieldset>
  )
}
