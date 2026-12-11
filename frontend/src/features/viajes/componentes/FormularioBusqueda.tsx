import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { Icono } from '@/components/Icono'
import { Selector } from '@/components/Selector'
import { hoyIso } from '@/lib/fechas'
import { esquemaBusqueda, type DatosBusqueda } from '../esquemas'
import { urlResultados } from '../hooks/useBusquedaUrl'

interface FormularioBusquedaProps {
  inicial: DatosBusqueda
  ciudades: string[]
}

/** Origen ⇄ destino, fecha y "Buscar viajes". Se monta cuando ya hay ciudades. */
export function FormularioBusqueda({ inicial, ciudades }: FormularioBusquedaProps) {
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<DatosBusqueda>({ resolver: zodResolver(esquemaBusqueda), defaultValues: inicial })

  // Cada intercambio gira el ícono 180° y reinicia el deslizamiento de las ciudades.
  const [giros, setGiros] = useState(0)

  const intercambiar = () => {
    const { origen, destino } = getValues()
    setValue('origen', destino)
    setValue('destino', origen, { shouldValidate: !!errors.destino })
    setGiros((g) => g + 1)
  }

  // Alterna entre dos animaciones idénticas para que el navegador la reinicie en cada clic.
  const deslizarDesde = (lado: 'arriba' | 'abajo') =>
    giros === 0 ? '' : `deslizar-desde-${lado}-${giros % 2} motion-reduce:animate-none`

  const opciones = ciudades.map((c) => (
    <option key={c} value={c}>
      {c}
    </option>
  ))

  return (
    <form noValidate onSubmit={handleSubmit((d) => navigate(urlResultados(d)))} aria-label="Buscar viajes">
      <div className="grid items-start gap-4 md:grid-cols-[1fr_auto_1fr_minmax(0,0.9fr)_auto]">
        <Campo etiqueta="Origen" htmlFor="origen" error={errors.origen?.message}>
          <Selector
            id="origen"
            conError={!!errors.origen}
            className={`h-[56px] text-[17px] ${deslizarDesde('abajo')}`}
            {...register('origen')}
          >
            {opciones}
          </Selector>
        </Campo>

        <button
          type="button"
          onClick={intercambiar}
          className="mx-auto flex size-11 items-center justify-center rounded-full border border-borde bg-fondo text-azul hover:bg-azul-claro md:mt-[33px]"
          aria-label="Intercambiar origen y destino"
        >
          <Icono
            nombre="intercambiar"
            tamano={18}
            className={`transition-transform duration-200 ease-out motion-reduce:transition-none ${
              giros % 2 === 1 ? 'rotate-180' : ''
            }`}
          />
        </button>

        <Campo etiqueta="Destino" htmlFor="destino" error={errors.destino?.message}>
          <Selector
            id="destino"
            conError={!!errors.destino}
            className={`h-[56px] text-[17px] ${deslizarDesde('arriba')}`}
            {...register('destino')}
          >
            {opciones}
          </Selector>
        </Campo>

        <Campo etiqueta="Fecha de viaje" htmlFor="fecha" error={errors.fecha?.message}>
          <Entrada
            id="fecha"
            type="date"
            min={hoyIso()}
            conError={!!errors.fecha}
            className="h-[56px] text-[17px] font-semibold"
            {...register('fecha')}
          />
        </Campo>

        <Boton type="submit" variante="acento" tamano="lg" className="h-[56px] text-[17px] md:mt-[26px]">
          <Icono nombre="buscar" tamano={18} strokeWidth={2.5} />
          Buscar viajes
        </Boton>
      </div>
    </form>
  )
}
