import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Campo } from '@/components/Campo'
import { Selector } from '@/components/Selector'
import { config } from '@/config'
import { esquemaPse, type DatosPseForm } from '../esquemas'

export const ID_FORM_PSE = 'form-pago-pse'

const bancos = [
  'Bancolombia',
  'Banco de Bogotá',
  'Davivienda',
  'BBVA Colombia',
  'Banco de Occidente',
  'Banco Popular',
  'Banco Caja Social',
  'Nequi',
  // Solo con mocks: simula un débito rechazado tras la espera de la pasarela.
  ...(config.usarMocks ? ['Banco de pruebas (rechaza)'] : []),
]

export function FormularioPse({ onPagar }: { onPagar: (datos: DatosPseForm) => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DatosPseForm>({
    resolver: zodResolver(esquemaPse),
    defaultValues: { banco: '', tipoPersona: 'natural' },
  })

  return (
    <form id={ID_FORM_PSE} noValidate onSubmit={handleSubmit(onPagar)} className="flex flex-col gap-5">
      <Campo etiqueta="Banco" htmlFor="pse-banco" error={errors.banco?.message}>
        <Selector id="pse-banco" conError={!!errors.banco} className="font-medium" {...register('banco')}>
          <option value="">Elige tu banco</option>
          {bancos.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </Selector>
      </Campo>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-etiqueta">Tipo de persona</legend>
        <div className="flex gap-6 text-[15px] text-oscuro">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" value="natural" className="size-4 accent-azul" {...register('tipoPersona')} />
            Natural
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" value="juridica" className="size-4 accent-azul" {...register('tipoPersona')} />
            Jurídica
          </label>
        </div>
      </fieldset>
      <p className="text-sm text-gris">Al pagar te llevamos a la página de tu banco para autorizar el débito.</p>
    </form>
  )
}
