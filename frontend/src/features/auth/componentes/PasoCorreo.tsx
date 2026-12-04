import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { esquemaCorreo, type DatosCorreo } from '../esquemas'

interface PasoCorreoProps {
  enviando: boolean
  onEnviar: (correo: string) => void
}

export function PasoCorreo({ enviando, onEnviar }: PasoCorreoProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<DatosCorreo>({ resolver: zodResolver(esquemaCorreo), defaultValues: { correo: '' } })

  return (
    <form noValidate onSubmit={handleSubmit((d) => onEnviar(d.correo))}>
      <h2 className="text-[22px] font-bold text-oscuro">Escribe tu correo</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-gris">
        Te enviamos un enlace para crear una contraseña nueva.
      </p>
      <Campo etiqueta="Correo electrónico" htmlFor="correo-recuperar" error={errors.correo?.message} className="mt-5">
        <Entrada
          id="correo-recuperar"
          type="email"
          autoComplete="email"
          placeholder="nombre@correo.com"
          conError={!!errors.correo}
          {...register('correo')}
        />
      </Campo>
      <Boton type="submit" anchoCompleto className="mt-4" cargando={enviando}>
        Enviar enlace
      </Boton>
    </form>
  )
}
