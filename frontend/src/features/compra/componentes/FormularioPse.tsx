import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Campo } from '@/components/Campo'
import { Icono } from '@/components/Icono'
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
  'Banco de pruebas (rechaza)',
]

function FormularioPseSimulado({ onPagar }: { onPagar: (datos?: DatosPseForm) => void }) {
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

export function FormularioPse({ onPagar }: { onPagar: (datos?: DatosPseForm) => void }) {
  if (config.usarMocks) {
    return <FormularioPseSimulado onPagar={onPagar} />
  }

  return (
    <form
      id={ID_FORM_PSE}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        onPagar()
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex items-start gap-3.5 rounded-campo border border-borde bg-fondo/60 p-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-azul-claro text-azul">
          <Icono nombre="banco" tamano={20} />
        </span>
        <div className="text-sm leading-relaxed text-oscuro">
          <p className="font-semibold">Pago en línea con PSE</p>
          <p className="mt-1 text-gris">
            Serás redirigido de forma segura a Mercado Pago para elegir tu banco y autorizar el pago con PSE. Al
            finalizar, volverás automáticamente a Kamino para ver tus tiquetes.
          </p>
        </div>
      </div>
    </form>
  )
}
