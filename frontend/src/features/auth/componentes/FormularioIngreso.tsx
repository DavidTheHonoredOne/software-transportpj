import { useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router'
import { authApi } from '@/api/auth'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Casilla } from '@/components/Casilla'
import { Entrada } from '@/components/Entrada'
import { esquemaIngreso, type DatosIngreso } from '../esquemas'
import { useAplicarErrores } from '../hooks/useAplicarErrores'
import { useEntrarConSesion } from '../hooks/useEntrarConSesion'

export function FormularioIngreso() {
  const entrar = useEntrarConSesion()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<DatosIngreso>({
    resolver: zodResolver(esquemaIngreso),
    defaultValues: { correo: '', contrasena: '', recordar: false },
  })
  const { errorGeneral, aplicar, limpiar } = useAplicarErrores(setError, ['correo', 'contrasena'])

  const enviandoRef = useRef(false)
  const mutacion = useMutation({
    mutationFn: ({ correo, contrasena }: DatosIngreso) => authApi.ingresar({ correo, contrasena }),
    onSuccess: (sesion, datos) => entrar(sesion, datos.recordar),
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
      className="flex flex-col gap-5"
    >
      {errorGeneral && <Aviso titulo="No pudimos ingresar">{errorGeneral}</Aviso>}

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

      <Campo
        etiqueta="Contraseña"
        htmlFor="contrasena"
        error={errors.contrasena?.message}
        accion={
          <Link to="/recuperar" className="text-sm font-bold text-azul hover:underline">
            ¿La olvidaste?
          </Link>
        }
      >
        <Entrada
          id="contrasena"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          conError={!!errors.contrasena}
          {...register('contrasena')}
        />
      </Campo>

      <Casilla etiqueta="Mantener sesión iniciada" {...register('recordar')} />

      <Boton type="submit" tamano="lg" anchoCompleto cargando={mutacion.isPending}>
        Ingresar
      </Boton>
    </form>
  )
}
