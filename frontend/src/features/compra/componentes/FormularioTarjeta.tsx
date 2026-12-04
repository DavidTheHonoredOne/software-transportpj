import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { Selector } from '@/components/Selector'
import { esquemaTarjeta, type DatosTarjetaForm } from '../esquemas'

export const ID_FORM_TARJETA = 'form-pago-tarjeta'

const agruparNumero = (v: string) =>
  v
    .replace(/\D/g, '')
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ')

const formatearVence = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}

export function FormularioTarjeta({ onPagar }: { onPagar: (datos: DatosTarjetaForm) => void }) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<DatosTarjetaForm>({
    resolver: zodResolver(esquemaTarjeta),
    defaultValues: { numero: '', nombre: '', vence: '', cvv: '', cuotas: 1 },
  })

  return (
    <form id={ID_FORM_TARJETA} noValidate onSubmit={handleSubmit(onPagar)} className="flex flex-col gap-5">
      <Campo etiqueta="Número de la tarjeta" htmlFor="tarjeta-numero" error={errors.numero?.message}>
        <Controller
          control={control}
          name="numero"
          render={({ field }) => (
            <Entrada
              id="tarjeta-numero"
              inputMode="numeric"
              autoComplete="cc-number"
              placeholder="0000 0000 0000 0000"
              conError={!!errors.numero}
              className="tracking-wider"
              {...field}
              onChange={(e) => field.onChange(agruparNumero(e.target.value))}
            />
          )}
        />
      </Campo>
      <Campo etiqueta="Nombre como aparece en la tarjeta" htmlFor="tarjeta-nombre" error={errors.nombre?.message}>
        <Entrada id="tarjeta-nombre" autoComplete="cc-name" conError={!!errors.nombre} {...register('nombre')} />
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Vence (MM/AA)" htmlFor="tarjeta-vence" error={errors.vence?.message}>
          <Controller
            control={control}
            name="vence"
            render={({ field }) => (
              <Entrada
                id="tarjeta-vence"
                inputMode="numeric"
                autoComplete="cc-exp"
                placeholder="MM/AA"
                conError={!!errors.vence}
                {...field}
                onChange={(e) => field.onChange(formatearVence(e.target.value))}
              />
            )}
          />
        </Campo>
        <Campo etiqueta="CVV" htmlFor="tarjeta-cvv" error={errors.cvv?.message}>
          <Entrada
            id="tarjeta-cvv"
            type="password"
            inputMode="numeric"
            autoComplete="cc-csc"
            maxLength={4}
            placeholder="•••"
            conError={!!errors.cvv}
            {...register('cvv')}
          />
        </Campo>
      </div>
      <Campo etiqueta="Cuotas" htmlFor="tarjeta-cuotas">
        <Selector id="tarjeta-cuotas" className="font-medium" {...register('cuotas', { valueAsNumber: true })}>
          {[1, 2, 3, 6, 12, 24, 36].map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? 'cuota' : 'cuotas'}
            </option>
          ))}
        </Selector>
      </Campo>
    </form>
  )
}
