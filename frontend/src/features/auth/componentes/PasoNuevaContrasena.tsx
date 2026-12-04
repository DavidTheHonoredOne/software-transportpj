import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { esquemaNuevaContrasena, type DatosNuevaContrasena } from '../esquemas'
import { MedidorContrasena } from './MedidorContrasena'

interface PasoNuevaContrasenaProps {
  guardando: boolean
  onGuardar: (contrasena: string) => void
}

export function PasoNuevaContrasena({ guardando, onGuardar }: PasoNuevaContrasenaProps) {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<DatosNuevaContrasena>({
    resolver: zodResolver(esquemaNuevaContrasena),
    defaultValues: { contrasena: '', confirmar: '' },
  })
  const contrasena = useWatch({ control, name: 'contrasena' })

  return (
    <form noValidate onSubmit={handleSubmit((d) => onGuardar(d.contrasena))}>
      <h2 className="text-[22px] font-bold text-oscuro">Crea tu nueva contraseña</h2>
      <Campo etiqueta="Nueva contraseña" htmlFor="nueva" error={errors.contrasena?.message} className="mt-4">
        <Entrada
          id="nueva"
          type="password"
          autoComplete="new-password"
          conError={!!errors.contrasena}
          {...register('contrasena')}
        />
      </Campo>
      <MedidorContrasena contrasena={contrasena} />
      <Campo etiqueta="Confirmar contraseña" htmlFor="confirmar-nueva" error={errors.confirmar?.message} className="mt-5">
        <Entrada
          id="confirmar-nueva"
          type="password"
          autoComplete="new-password"
          conError={!!errors.confirmar}
          {...register('confirmar')}
        />
      </Campo>
      <Boton type="submit" anchoCompleto className="mt-4" cargando={guardando}>
        Guardar y entrar
      </Boton>
    </form>
  )
}
