import { useRef } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { authApi } from '@/api/auth'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Casilla } from '@/components/Casilla'
import { Entrada } from '@/components/Entrada'
import { Selector } from '@/components/Selector'
import { esquemaRegistro, tiposDocumento, type DatosRegistro, type DatosRegistroEntrada } from '../esquemas'
import { useAplicarErrores } from '../hooks/useAplicarErrores'
import { useEntrarConSesion } from '../hooks/useEntrarConSesion'
import { RequisitosContrasena } from './RequisitosContrasena'

const camposApi = ['nombres', 'apellidos', 'numeroDocumento', 'correo', 'celular', 'contrasena', 'aceptaTerminos'] as const

export function FormularioRegistro() {
  const entrar = useEntrarConSesion()
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<DatosRegistroEntrada, unknown, DatosRegistro>({
    resolver: zodResolver(esquemaRegistro),
    defaultValues: {
      nombres: '',
      apellidos: '',
      tipoDocumento: 'CC',
      numeroDocumento: '',
      correo: '',
      celular: '',
      contrasena: '',
      confirmar: '',
      aceptaTerminos: false,
    },
  })
  const contrasena = useWatch({ control, name: 'contrasena' })
  const { errorGeneral, aplicar, limpiar } = useAplicarErrores(setError, camposApi)

  const enviandoRef = useRef(false)
  const mutacion = useMutation({
    mutationFn: (d: DatosRegistro) =>
      authApi.registrar({
        nombres: d.nombres,
        apellidos: d.apellidos,
        tipoDocumento: d.tipoDocumento,
        numeroDocumento: d.numeroDocumento,
        correo: d.correo,
        celular: d.celular,
        contrasena: d.contrasena,
        aceptaTerminos: true,
      }),
    onSuccess: (sesion) => entrar(sesion),
    onError: aplicar,
    onSettled: () => {
      enviandoRef.current = false
    },
  })

  return (
    <form
      noValidate
      onSubmit={(e) => {
        void handleSubmit((datos) => {
          if (enviandoRef.current || mutacion.isPending) return
          enviandoRef.current = true
          limpiar()
          mutacion.mutate(datos)
        })(e)
      }}
    >
      {errorGeneral && (
        <Aviso titulo="No pudimos crear tu cuenta" className="mb-5">
          {errorGeneral}
        </Aviso>
      )}

      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
        <Campo etiqueta="Nombres" htmlFor="nombres" error={errors.nombres?.message}>
          <Entrada id="nombres" autoComplete="given-name" conError={!!errors.nombres} {...register('nombres')} />
        </Campo>
        <Campo etiqueta="Apellidos" htmlFor="apellidos" error={errors.apellidos?.message}>
          <Entrada id="apellidos" autoComplete="family-name" conError={!!errors.apellidos} {...register('apellidos')} />
        </Campo>
        <Campo etiqueta="Tipo de documento" htmlFor="tipoDocumento">
          <Selector id="tipoDocumento" className="font-medium" {...register('tipoDocumento')}>
            {tiposDocumento.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.texto}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Número de documento" htmlFor="numeroDocumento" error={errors.numeroDocumento?.message}>
          <Entrada
            id="numeroDocumento"
            inputMode="numeric"
            conError={!!errors.numeroDocumento}
            {...register('numeroDocumento')}
          />
        </Campo>
        <Campo etiqueta="Correo electrónico" htmlFor="correo" error={errors.correo?.message}>
          <Entrada
            id="correo"
            type="email"
            autoComplete="email"
            placeholder="nombre@correo.com"
            conError={!!errors.correo}
            {...register('correo')}
          />
        </Campo>
        <Campo etiqueta="Celular" htmlFor="celular" error={errors.celular?.message}>
          <Entrada
            id="celular"
            type="tel"
            autoComplete="tel-national"
            placeholder="300 000 0000"
            conError={!!errors.celular}
            {...register('celular')}
          />
        </Campo>
        <Campo etiqueta="Contraseña" htmlFor="contrasena" error={errors.contrasena?.message}>
          <Entrada
            id="contrasena"
            type="password"
            autoComplete="new-password"
            conError={!!errors.contrasena}
            {...register('contrasena')}
          />
        </Campo>
        <Campo etiqueta="Confirmar contraseña" htmlFor="confirmar" error={errors.confirmar?.message}>
          <Entrada
            id="confirmar"
            type="password"
            autoComplete="new-password"
            conError={!!errors.confirmar}
            {...register('confirmar')}
          />
        </Campo>
      </div>

      <div className="mt-4">
        <RequisitosContrasena contrasena={contrasena} />
      </div>

      <div className="mt-5">
        <Casilla
          etiqueta="Acepto los términos y la política de tratamiento de datos."
          aria-invalid={!!errors.aceptaTerminos || undefined}
          {...register('aceptaTerminos')}
        />
        {errors.aceptaTerminos && (
          <p role="alert" className="mt-1.5 text-[13px] font-medium text-rojo">
            {errors.aceptaTerminos.message}
          </p>
        )}
      </div>

      <Boton type="submit" tamano="lg" anchoCompleto className="mt-6" cargando={mutacion.isPending}>
        Crear cuenta
      </Boton>
    </form>
  )
}
