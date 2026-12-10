import dayjs from 'dayjs'
import { http, HttpResponse } from 'msw'
import type { LoginDatos, RegistroDatos, RestablecerDatos, SesionRespuesta } from '@/types'
import { db, guardar } from '../db'
import type { UsuarioDb } from '../modelo'
import { API, autenticar, crearToken, error, latencia, nuevoId, usuarioPublico } from '../utils'

const VENCE_RECUPERACION_MIN = 30

const sesion = (u: UsuarioDb): SesionRespuesta => ({ token: crearToken(u.id), usuario: usuarioPublico(u) })

const buscarPorCorreo = (correo: string) =>
  db.usuarios.find((u) => u.correo.toLowerCase() === correo.trim().toLowerCase())

const contrasenaValida = (c: string) => c.length >= 8 && /[A-Z]/.test(c) && /\d/.test(c)

function enmascararCorreo(correo: string) {
  const [usuario, dominio] = correo.split('@')
  return `${usuario.charAt(0)}•••@${dominio}`
}

/** Lee el payload de un ID token de Google (sin verificar firma: eso lo hará el backend real). */
function leerCredencialGoogle(credencial: string) {
  try {
    const payload = JSON.parse(atob(credencial.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return {
      correo: String(payload.email),
      nombres: String(payload.given_name ?? 'Usuario'),
      apellidos: String(payload.family_name ?? 'Google'),
    }
  } catch {
    // Botón simulado (sin VITE_GOOGLE_CLIENT_ID): siempre la misma cuenta de prueba.
    return { correo: 'google@kamino.test', nombres: 'Gabriela', apellidos: 'Gómez' }
  }
}

/** Avisa a la barra de mocks que se "envió" un correo (ver BarraMocks). */
function simularCorreo(correo: string, enlace: string) {
  window.dispatchEvent(new CustomEvent('kamino:correo-simulado', { detail: { correo, enlace } }))
}

export const authHandlers = [
  http.post(`${API}/auth/login`, async ({ request }) => {
    await latencia()
    const { correo, contrasena } = (await request.json()) as LoginDatos
    if (!correo || !contrasena) {
      return error(400, 'DATOS_INVALIDOS', 'Escribe tu correo y tu contraseña.')
    }
    const usuario = buscarPorCorreo(correo)
    if (!usuario || usuario.contrasena !== contrasena) {
      return error(401, 'CREDENCIALES_INVALIDAS', 'El correo o la contraseña no coinciden.')
    }
    return HttpResponse.json(sesion(usuario))
  }),

  http.post(`${API}/auth/registro`, async ({ request }) => {
    await latencia()
    const datos = (await request.json()) as RegistroDatos
    const detalles: Record<string, string> = {}
    if (!datos.nombres?.trim()) detalles.nombres = 'Escribe tus nombres.'
    if (!datos.apellidos?.trim()) detalles.apellidos = 'Escribe tus apellidos.'
    if (!datos.numeroDocumento?.trim()) detalles.numeroDocumento = 'Escribe tu número de documento.'
    if (!/^\S+@\S+\.\S+$/.test(datos.correo ?? '')) detalles.correo = 'Escribe un correo válido.'
    if (!contrasenaValida(datos.contrasena ?? '')) detalles.contrasena = 'La contraseña no cumple los requisitos.'
    if (datos.aceptaTerminos !== true) detalles.aceptaTerminos = 'Debes aceptar los términos.'
    if (Object.keys(detalles).length) {
      return error(400, 'DATOS_INVALIDOS', 'Revisa los datos del formulario.', detalles)
    }
    if (buscarPorCorreo(datos.correo)) {
      return error(409, 'CORREO_REGISTRADO', 'Ya existe una cuenta con ese correo.', {
        correo: 'Ya existe una cuenta con ese correo.',
      })
    }
    const usuario: UsuarioDb = {
      id: nuevoId('u'),
      nombres: datos.nombres.trim(),
      apellidos: datos.apellidos.trim(),
      correo: datos.correo.trim().toLowerCase(),
      contrasena: datos.contrasena,
      tipoDocumento: datos.tipoDocumento,
      numeroDocumento: datos.numeroDocumento.trim(),
      celular: datos.celular,
      rol: 'cliente',
    }
    db.usuarios.push(usuario)
    guardar()
    return HttpResponse.json(sesion(usuario), { status: 201 })
  }),

  http.post(`${API}/auth/google`, async ({ request }) => {
    await latencia()
    const { credencial } = (await request.json()) as { credencial?: string }
    if (!credencial) return error(401, 'CREDENCIALES_INVALIDAS', 'Google no confirmó tu identidad.')
    const datos = leerCredencialGoogle(credencial)
    let usuario = buscarPorCorreo(datos.correo)
    if (!usuario) {
      usuario = {
        id: nuevoId('u'),
        ...datos,
        contrasena: crypto.randomUUID(),
        tipoDocumento: 'CC',
        numeroDocumento: '',
        celular: '',
        rol: 'cliente',
      }
      db.usuarios.push(usuario)
      guardar()
    }
    return HttpResponse.json(sesion(usuario))
  }),

  http.get(`${API}/auth/yo`, ({ request }) => {
    const usuario = autenticar(request)
    if (usuario instanceof Response) return usuario
    return HttpResponse.json(usuarioPublico(usuario))
  }),

  http.post(`${API}/auth/recuperar`, async ({ request }) => {
    await latencia()
    const { correo } = (await request.json()) as { correo?: string }
    if (!correo || !/^\S+@\S+\.\S+$/.test(correo)) {
      return error(400, 'DATOS_INVALIDOS', 'Escribe un correo válido.', { correo: 'Escribe un correo válido.' })
    }
    // Siempre 202, exista o no la cuenta (no revelar qué correos están registrados).
    const usuario = buscarPorCorreo(correo)
    if (usuario) {
      const token = crypto.randomUUID()
      db.tokensRecuperacion.push({
        token,
        correo: usuario.correo,
        expiraEn: dayjs().add(VENCE_RECUPERACION_MIN, 'minute').format(),
        usado: false,
      })
      guardar()
      simularCorreo(usuario.correo, `/recuperar?token=${token}`)
    }
    return HttpResponse.json(
      { correoEnmascarado: enmascararCorreo(correo.trim()), venceEnMinutos: VENCE_RECUPERACION_MIN },
      { status: 202 },
    )
  }),

  http.post(`${API}/auth/restablecer`, async ({ request }) => {
    await latencia()
    const { token, contrasena } = (await request.json()) as RestablecerDatos
    const registro = db.tokensRecuperacion.find((t) => t.token === token)
    if (!registro || registro.usado || dayjs(registro.expiraEn).isBefore(dayjs())) {
      return error(410, 'ENLACE_VENCIDO', 'El enlace venció o ya se usó. Pide uno nuevo.')
    }
    if (!contrasenaValida(contrasena ?? '')) {
      return error(400, 'DATOS_INVALIDOS', 'La contraseña no cumple los requisitos.', {
        contrasena: 'La contraseña no cumple los requisitos.',
      })
    }
    const usuario = buscarPorCorreo(registro.correo)!
    usuario.contrasena = contrasena
    registro.usado = true
    guardar()
    return HttpResponse.json(sesion(usuario))
  }),

  http.get(`${API}/auth/recuperar/validar`, async ({ request }) => {
    await latencia()
    const url = new URL(request.url)
    const token = url.searchParams.get('token')
    if (!token) {
      return HttpResponse.json(
        { valido: false, motivo: 'INVALIDO', mensaje: 'No se proporcionó un token de recuperación.' },
        { status: 200 },
      )
    }
    const registro = db.tokensRecuperacion.find((t) => t.token === token)
    if (!registro) {
      return HttpResponse.json(
        { valido: false, motivo: 'INVALIDO', mensaje: 'El enlace de recuperación no existe o es inválido.' },
        { status: 200 },
      )
    }
    if (registro.usado) {
      return HttpResponse.json(
        { valido: false, motivo: 'USADO', mensaje: 'Este enlace ya fue utilizado. Solicita uno nuevo.' },
        { status: 200 },
      )
    }
    if (dayjs(registro.expiraEn).isBefore(dayjs())) {
      return HttpResponse.json(
        { valido: false, motivo: 'EXPIRADO', mensaje: 'El enlace expiró. Solicita uno nuevo.' },
        { status: 200 },
      )
    }
    return HttpResponse.json(
      { valido: true, motivo: 'VALIDO', mensaje: 'El enlace es válido.' },
      { status: 200 },
    )
  }),
]
