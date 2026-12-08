import { useState, useEffect } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { authApi } from '@/api/auth'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Contenedor } from '@/components/Contenedor'
import { EnlaceVolver } from '@/components/EnlaceVolver'
import { Icono } from '@/components/Icono'
import { Insignia } from '@/components/Insignia'
import { Tarjeta } from '@/components/Tarjeta'
import type { RecuperarRespuesta, ValidarTokenRespuesta } from '@/types'
import { PasoCorreo } from '../componentes/PasoCorreo'
import { PasoNuevaContrasena } from '../componentes/PasoNuevaContrasena'
import { useEntrarConSesion } from '../hooks/useEntrarConSesion'

const BROADCAST_CHANNEL = 'kamino-recuperacion'
const TIEMPO_REENVIO_S = 30

type Paso = 'correo' | 'espera' | 'validando' | 'nueva' | 'invalido' | 'exito'

type EventoBroadcast = { tipo: 'ENLACE_ABIERTO' | 'CONTRASENA_ACTUALIZADA'; ts: number }

/**
 * Recuperar contraseña — flujo progresivo en una sola tarjeta.
 *
 * Paso 1: escribe correo → POST /auth/recuperar (202)
 * Paso 2: espera activa (temporizador 30 s, reenviar, otro correo)
 * Paso 3: validar token antes de mostrar formulario → si inválido, error sin campos;
 *         si válido, nueva contraseña + guardar y entrar.
 *
 * Sincronización entre pestañas vía BroadcastChannel + localStorage (fallback).
 */
export function RecuperarContrasena() {
  const [params, setParams] = useSearchParams()
  const token = params.get('token')
  const entrar = useEntrarConSesion()

  const [correo, setCorreo] = useState('')
  const [enviado, setEnviado] = useState<RecuperarRespuesta | null>(null)
  const [tokenEstado, setTokenEstado] = useState<'pendiente' | 'valido' | 'invalido' | null>(null)
  const [tokenMensaje, setTokenMensaje] = useState('')
  const [enlaceAbiertoOtraPestana, setEnlaceAbiertoOtraPestana] = useState(false)
  const [contrasenaActualizada, setContrasenaActualizada] = useState(false)
  const [reenvioHabilitado, setReenvioHabilitado] = useState(false)

  /* ---------- Mutaciones ---------- */

  const solicitar = useMutation({
    mutationFn: authApi.recuperar,
    onSuccess: (respuesta) => {
      setEnviado(respuesta)
      setReenvioHabilitado(false)
      setTimeout(() => setReenvioHabilitado(true), TIEMPO_REENVIO_S * 1000)
    },
  })

  const validar = useMutation({
    mutationFn: authApi.validarToken,
    onSuccess: (res: ValidarTokenRespuesta) => {
      if (res.valido) {
        setTokenEstado('valido')
      } else {
        setTokenEstado('invalido')
        setTokenMensaje(res.mensaje)
      }
    },
    onError: () => {
      setTokenEstado('invalido')
      setTokenMensaje('No se pudo verificar el enlace. Intenta solicitar uno nuevo.')
    },
  })

  const restablecer = useMutation({
    mutationFn: (contrasena: string) =>
      authApi.restablecer({ token: token ?? '', contrasena }),
    onSuccess: (sesion) => {
      setContrasenaActualizada(true)
      notificarOtrasPestanas('CONTRASENA_ACTUALIZADA')
      entrar(sesion)
    },
  })

  /* ---------- Sincronización entre pestañas ---------- */

  useEffect(() => {
    const bc = new BroadcastChannel(BROADCAST_CHANNEL)

    const onBroadcast = (event: MessageEvent<EventoBroadcast>) => {
      const { tipo } = event.data
      if (tipo === 'ENLACE_ABIERTO' && enviado && !token) {
        setEnlaceAbiertoOtraPestana(true)
      } else if (tipo === 'CONTRASENA_ACTUALIZADA' && enviado && !token) {
        setContrasenaActualizada(true)
        setEnviado(null)
      }
    }
    bc.onmessage = onBroadcast

    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'kamino-recuperacion-event') return
      try {
        const ev = JSON.parse(e.newValue ?? '{}') as EventoBroadcast
        if (ev.tipo === 'ENLACE_ABIERTO' && enviado && !token) {
          setEnlaceAbiertoOtraPestana(true)
        } else if (ev.tipo === 'CONTRASENA_ACTUALIZADA' && enviado && !token) {
          setContrasenaActualizada(true)
          setEnviado(null)
        }
      } catch {
        // Ignorar payload mal formado
      }
    }
    window.addEventListener('storage', onStorage)

    return () => {
      bc.close()
      window.removeEventListener('storage', onStorage)
    }
  }, [enviado, token])

  const notificarOtrasPestanas = (tipo: EventoBroadcast['tipo']) => {
    const payload: EventoBroadcast = { tipo, ts: Date.now() }
    try {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL)
      bc.postMessage(payload)
      bc.close()
    } catch {
      // BroadcastChannel no disponible: localStorage ya cubre el fallback
    }
    try {
      window.localStorage.setItem('kamino-recuperacion-event', JSON.stringify(payload))
    } catch {
      // localStorage no disponible en entornos restringidos
    }
  }

  /* ---------- Disparar validación del token cuando existe ---------- */

  useEffect(() => {
    if (token && tokenEstado === null) {
      validar.mutate(token)
    }
  }, [token, tokenEstado, validar])

  /* ---------- Lógica de paso actual ---------- */

  let paso: Paso = 'correo'
  if (contrasenaActualizada) {
    paso = 'exito'
  } else if (token) {
    paso = tokenEstado === null ? 'validando' : tokenEstado === 'valido' ? 'nueva' : 'invalido'
  } else if (enviado) {
    paso = 'espera'
  }

  const pasoActualIndex =
    paso === 'correo'
      ? 0
      : paso === 'espera'
        ? 1
        : 2

  const labelsPasos = ['Correo', 'Revisa tu bandeja', 'Nueva contraseña']

  const errorSolicitud = solicitar.error ? leerErrorApi(solicitar.error).mensaje : null
  const errorRestablecer = restablecer.error ? leerErrorApi(restablecer.error) : null

  const irACorreo = () => {
    restablecer.reset()
    setParams({}, { replace: true })
    setEnviado(null)
    setTokenEstado(null)
    setTokenMensaje('')
    setContrasenaActualizada(false)
    setEnlaceAbiertoOtraPestana(false)
    setReenvioHabilitado(false)
  }

  /* ---------- Render ---------- */

  return (
    <Contenedor className="py-14">
      <EnlaceVolver a="/ingresar">Volver a ingresar</EnlaceVolver>

      <h1 className="mt-7 text-[38px] font-bold tracking-tight text-oscuro">
        Recuperar contraseña
      </h1>
      <p className="mt-1 text-[17px] text-gris">Tres pasos y vuelves a viajar.</p>

      <div className="mt-9 mb-8">
        <p className="text-[13px] font-semibold text-gris tracking-wide uppercase">Progreso</p>
        <div className="mt-3 flex items-center gap-2">
          {labelsPasos.map((label, i) => (
            <span key={label} className="flex items-center gap-1.5">
              <Insignia
                tono={
                  i < pasoActualIndex
                    ? 'verde'
                    : i === pasoActualIndex
                      ? 'azul'
                      : 'gris'
                }
                className={i === pasoActualIndex ? '!bg-azul !text-white' : ''}
              >
                {i + 1}. {label}
              </Insignia>
              {i < labelsPasos.length - 1 && (
                <span className="text-[11px] text-gris-claro">→</span>
              )}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-8 flex justify-center">
        <Tarjeta className="w-full max-w-md p-8 transition-all duration-250">

          {paso === 'correo' && (
            <div className="space-y-5">
              <h2 className="text-[22px] font-bold text-oscuro">Escribe tu correo</h2>
              <PasoCorreo
                enviando={solicitar.isPending}
                onEnviar={(c) => {
                  setCorreo(c)
                  solicitar.mutate(c)
                }}
              />
              {errorSolicitud && <Aviso className="mt-4">{errorSolicitud}</Aviso>}
            </div>
          )}

          {paso === 'espera' && (
            <PasoEspera
              correoEnmascarado={enviado?.correoEnmascarado ?? ''}
              venceEnMinutos={enviado?.venceEnMinutos ?? 30}
              reenviando={solicitar.isPending}
              reenvioHabilitado={reenvioHabilitado}
              enlaceAbiertoOtraPestana={enlaceAbiertoOtraPestana}
              onReenviar={() => solicitar.mutate(correo)}
              onUsarOtroCorreo={irACorreo}
            />
          )}

          {paso === 'validando' && (
            <div className="text-center py-12">
              <Icono nombre="reloj" tamano={32} className="mx-auto text-azul" />
              <h2 className="mt-5 text-[22px] font-bold text-oscuro">Verificando enlace…</h2>
              <p className="mt-3 text-[15px] text-gris">
                Un momento, validamos tu enlace de recuperación.
              </p>
            </div>
          )}

          {paso === 'invalido' && (
            <PasoTokenInvalido
              motivo={tokenMensaje}
              onNuevoEnlace={irACorreo}
            />
          )}

          {paso === 'nueva' && (
            <div className="space-y-5">
              <h2 className="text-[22px] font-bold text-oscuro">Crea tu nueva contraseña</h2>
              <PasoNuevaContrasena
                guardando={restablecer.isPending}
                onGuardar={(c) => restablecer.mutate(c)}
              />
              {errorRestablecer && (
                <Aviso className="mt-4" titulo={errorRestablecer.mensaje}>
                  {errorRestablecer.codigo === 'ENLACE_VENCIDO' && (
                    <button
                      type="button"
                      onClick={irACorreo}
                      className="font-bold underline"
                    >
                      Solicitar un nuevo enlace
                    </button>
                  )}
                </Aviso>
              )}
            </div>
          )}

          {paso === 'exito' && (
            <div className="text-center py-12">
              <Icono nombre="check" tamano={40} className="mx-auto text-verde" />
              <h2 className="mt-5 text-[22px] font-bold text-oscuro">
                ¡Tu contraseña ya fue actualizada!
              </h2>
              <p className="mt-3 text-[15px] text-gris">
                Puedes iniciar sesión con tu nueva contraseña.
              </p>
              <Boton
                type="button"
                anchoCompleto
                className="mt-6"
                onClick={() => {
                  window.location.pathname = '/ingresar'
                }}
              >
                Iniciar sesión
              </Boton>
            </div>
          )}
        </Tarjeta>
      </div>
    </Contenedor>
  )
}

/**
 * Paso 2 — Pantalla de espera tras enviar el correo.
 */
function PasoEspera({
  correoEnmascarado,
  venceEnMinutos,
  reenviando,
  reenvioHabilitado,
  enlaceAbiertoOtraPestana,
  onReenviar,
  onUsarOtroCorreo,
}: {
  correoEnmascarado: string
  venceEnMinutos: number
  reenviando: boolean
  reenvioHabilitado: boolean
  enlaceAbiertoOtraPestana: boolean
  onReenviar: () => void
  onUsarOtroCorreo: () => void
}) {
  const [restantes, setRestantes] = useState(TIEMPO_REENVIO_S)

  useEffect(() => {
    if (!reenvioHabilitado && restantes > 0) {
      const id = setInterval(() => {
        setRestantes((r) => (r <= 1 ? 0 : r - 1))
      }, 1000)
      return () => clearInterval(id)
    }
  }, [reenvioHabilitado, restantes])

  const reloj = `${Math.floor(restantes / 60)}:${String(restantes % 60).padStart(2, '0')}`

  return (
    <div className="text-center space-y-4">
      <span className="mx-auto flex size-20 items-center justify-center rounded-full bg-azul-claro text-azul">
        <Icono nombre="correo" tamano={32} />
      </span>
      <h2 className="text-[22px] font-bold text-oscuro">Revisa tu correo</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-gris" aria-live="polite">
        Enviamos el enlace a{' '}
        <b className="text-oscuro">{correoEnmascarado}</b>.
        <br />
        Revisa tu bandeja (o Spam) y haz clic en el botón para continuar.
      </p>
      <p className="mt-1 text-[13px] text-gris">
        El enlace vence en {venceEnMinutos} minutos.
      </p>

      {enlaceAbiertoOtraPestana && (
        <Aviso tono="info" className="mt-4">
          Detectamos que abriste el enlace en otra pestaña. Completa allí tu
          nueva contraseña.
        </Aviso>
      )}

      <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-center gap-3">
        {reenvioHabilitado ? (
          <Boton
            type="button"
            variante="secundario"
            cargando={reenviando}
            onClick={onReenviar}
          >
            Reenviar enlace
          </Boton>
        ) : (
          <span className="text-[13px] text-gris">
            Reenviar en {reloj}
          </span>
        )}
        <Boton
          type="button"
          variante="secundario"
          onClick={onUsarOtroCorreo}
          className="text-[13px] underline"
        >
          Usar otro correo
        </Boton>
      </div>
    </div>
  )
}

/**
 * Paso 3 — Token inválido / usado / expirado.
 * No renderiza campos de contraseña: solo mensaje claro y botón de acción.
 */
function PasoTokenInvalido({
  motivo,
  onNuevoEnlace,
}: {
  motivo: string
  onNuevoEnlace: () => void
}) {
  return (
    <div className="text-center space-y-4 py-4">
      <Icono nombre="alerta" tamano={36} className="mx-auto text-[#b93815]" />
      <h2 className="text-[22px] font-bold text-oscuro">Enlace no válido</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-gris">{motivo}</p>
      <Boton
        type="button"
        anchoCompleto
        className="mt-6"
        onClick={onNuevoEnlace}
      >
        Solicitar un nuevo enlace
      </Boton>
    </div>
  )
}
