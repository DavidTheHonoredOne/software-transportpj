import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { authApi } from '@/api/auth'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Contenedor } from '@/components/Contenedor'
import { EnlaceVolver } from '@/components/EnlaceVolver'
import type { RecuperarRespuesta } from '@/types'
import { PasoCorreo } from '../componentes/PasoCorreo'
import { PasoNuevaContrasena } from '../componentes/PasoNuevaContrasena'
import { PasoRevisarCorreo } from '../componentes/PasoRevisarCorreo'
import { TarjetaPaso } from '../componentes/TarjetaPaso'
import { useEntrarConSesion } from '../hooks/useEntrarConSesion'

/**
 * Paso 1: escribir el correo. Paso 2: revisar el correo (el enlace trae ?token=…).
 * Paso 3: con el token en la URL, crear la contraseña nueva.
 */
export function RecuperarContrasena() {
  const [params, setParams] = useSearchParams()
  const token = params.get('token')
  const entrar = useEntrarConSesion()
  const [correo, setCorreo] = useState('')
  const [enviado, setEnviado] = useState<RecuperarRespuesta | null>(null)
  const [envios, setEnvios] = useState(0)

  const solicitar = useMutation({
    mutationFn: authApi.recuperar,
    onSuccess: (respuesta) => {
      setEnviado(respuesta)
      setEnvios((n) => n + 1)
    },
  })

  const restablecer = useMutation({
    mutationFn: (contrasena: string) => authApi.restablecer({ token: token ?? '', contrasena }),
    onSuccess: (sesion) => entrar(sesion),
  })

  const paso = token ? 3 : enviado ? 2 : 1
  const errorSolicitud = solicitar.error ? leerErrorApi(solicitar.error).mensaje : null
  const errorRestablecer = restablecer.error ? leerErrorApi(restablecer.error) : null

  const pedirOtroEnlace = () => {
    restablecer.reset()
    setEnviado(null)
    setParams({}, { replace: true })
  }

  return (
    <Contenedor className="py-14">
      <EnlaceVolver a="/ingresar">Volver a ingresar</EnlaceVolver>
      <h1 className="mt-7 text-[38px] font-bold tracking-tight text-oscuro">Recuperar contraseña</h1>
      <p className="mt-1 text-[17px] text-gris">Tres pasos y vuelves a viajar.</p>

      <div className="mt-9 grid items-start gap-6 lg:grid-cols-3">
        <TarjetaPaso numero={1} activo={paso === 1}>
          <PasoCorreo
            enviando={solicitar.isPending}
            onEnviar={(c) => {
              setCorreo(c)
              solicitar.mutate(c)
            }}
          />
          {errorSolicitud && <Aviso className="mt-4">{errorSolicitud}</Aviso>}
        </TarjetaPaso>

        <TarjetaPaso numero={2} activo={paso === 2}>
          <PasoRevisarCorreo
            key={envios /* reinicia la espera de reenvío en cada envío */}
            correoEnmascarado={enviado?.correoEnmascarado ?? null}
            venceEnMinutos={enviado?.venceEnMinutos ?? 30}
            reenviando={solicitar.isPending}
            onReenviar={() => solicitar.mutate(correo)}
          />
        </TarjetaPaso>

        <TarjetaPaso numero={3} activo={paso === 3}>
          <PasoNuevaContrasena guardando={restablecer.isPending} onGuardar={(c) => restablecer.mutate(c)} />
          {errorRestablecer && (
            <Aviso className="mt-4" titulo={errorRestablecer.mensaje}>
              {errorRestablecer.codigo === 'ENLACE_VENCIDO' && (
                <button type="button" onClick={pedirOtroEnlace} className="font-bold underline">
                  Pedir un enlace nuevo
                </button>
              )}
            </Aviso>
          )}
        </TarjetaPaso>
      </div>
    </Contenedor>
  )
}
