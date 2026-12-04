import type { FieldArrayWithId, FieldErrors, UseFormRegister } from 'react-hook-form'
import { config } from '@/config'
import type { DatosPasajeros } from '../esquemas'
import { MAX_PASAJEROS } from '../hooks/useReserva'
import { TarjetaPasajero } from './TarjetaPasajero'

interface SeccionPasajerosProps {
  campos: FieldArrayWithId<DatosPasajeros, 'pasajeros'>[]
  register: UseFormRegister<DatosPasajeros>
  errores?: FieldErrors<DatosPasajeros>['pasajeros']
}

/** "2. Pasajeros": un formulario por silla elegida. */
export function SeccionPasajeros({ campos, register, errores }: SeccionPasajerosProps) {
  return (
    <section aria-labelledby="titulo-pasajeros">
      <div className="flex items-baseline justify-between">
        <h2 id="titulo-pasajeros" className="text-[22px] font-bold">
          2. Pasajeros
        </h2>
        <span className="text-sm font-bold text-azul">
          {campos.length} de {MAX_PASAJEROS}
        </span>
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {campos.length === 0 ? (
          <div className="rounded-tarjeta border border-dashed border-[#d0d5dd] bg-white px-6 py-10 text-center text-[15px] text-gris">
            Elige una silla en el mapa para escribir los datos del pasajero.
            <br />
            Apenas eliges la primera, la apartamos por <b className="text-oscuro">{config.reservaMinutos.toLocaleString('es-CO')} minutos</b>.
          </div>
        ) : (
          campos.map((campo, i) => (
            <TarjetaPasajero key={campo.id} indice={i} silla={campo.silla} register={register} errores={errores} />
          ))
        )}
      </div>
    </section>
  )
}
