import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { GoogleLogin } from '@react-oauth/google'
import { authApi } from '@/api/auth'
import { leerErrorApi } from '@/api/client'
import { config } from '@/config'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { useEntrarConSesion } from '../hooks/useEntrarConSesion'
import { LogoGoogle } from './LogoGoogle'

interface BotonGoogleProps {
  texto: 'Continuar con Google' | 'Registrarme con Google'
}

/**
 * Con VITE_GOOGLE_CLIENT_ID usa el botón oficial de Google (ID token real).
 * Sin él, simula el ingreso para poder probar el flujo con los mocks.
 */
export function BotonGoogle({ texto }: BotonGoogleProps) {
  const entrar = useEntrarConSesion()
  const [errorGoogle, setErrorGoogle] = useState<string | null>(null)
  const mutacion = useMutation({
    mutationFn: authApi.ingresarConGoogle,
    onSuccess: (sesion) => entrar(sesion, true),
    onError: (e) => setErrorGoogle(leerErrorApi(e).mensaje),
  })

  return (
    <div>
      {config.googleClientId ? (
        <div className="flex justify-center">
          <GoogleLogin
            onSuccess={(r) => r.credential && mutacion.mutate(r.credential)}
            onError={() => setErrorGoogle('Google no pudo confirmar tu identidad. Intenta de nuevo.')}
            text={texto === 'Continuar con Google' ? 'continue_with' : 'signup_with'}
            shape="rectangular"
            size="large"
            width="400"
          />
        </div>
      ) : (
        <Boton
          variante="secundario"
          anchoCompleto
          cargando={mutacion.isPending}
          onClick={() => mutacion.mutate('simulada')}
        >
          {!mutacion.isPending && <LogoGoogle />}
          {texto}
        </Boton>
      )}
      {errorGoogle && (
        <Aviso className="mt-3" titulo="No pudimos ingresar con Google">
          {errorGoogle}
        </Aviso>
      )}
    </div>
  )
}
