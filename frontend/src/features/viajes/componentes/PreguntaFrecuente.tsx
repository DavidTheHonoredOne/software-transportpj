import { useId, useState } from 'react'
import { Icono } from '@/components/Icono'
import { IconoInicio } from './IconoInicio'

interface PreguntaFrecuenteProps {
  pregunta: string
  respuesta: string
  abiertaInicial?: boolean
}

/** Pregunta desplegable: botón con aria-expanded y respuesta enlazada por aria-controls. */
export function PreguntaFrecuente({ pregunta, respuesta, abiertaInicial = false }: PreguntaFrecuenteProps) {
  const [abierta, setAbierta] = useState(abiertaInicial)
  const id = useId()

  return (
    <li className="rounded-tarjeta border border-borde bg-white transition-shadow duration-200 hover:shadow-sm">
      <h3>
        <button
          type="button"
          aria-expanded={abierta}
          aria-controls={id}
          onClick={() => setAbierta((a) => !a)}
          className="flex w-full items-center justify-between gap-4 rounded-tarjeta px-5 py-4 text-left text-[15px] font-bold text-oscuro transition-colors duration-200 hover:text-azul"
        >
          {pregunta}
          <span
            className={`flex size-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
              abierta ? 'bg-azul text-white' : 'bg-fondo text-oscuro'
            }`}
            aria-hidden="true"
          >
            {abierta ? <Icono nombre="x" tamano={13} strokeWidth={3} /> : <IconoInicio nombre="mas" tamano={13} strokeWidth={3} />}
          </span>
        </button>
      </h3>
      <div id={id} hidden={!abierta} className="aparecer px-5 pb-5 text-sm text-gris">
        {respuesta}
      </div>
    </li>
  )
}
