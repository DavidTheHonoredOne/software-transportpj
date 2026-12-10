import { api } from './client'
import type {
  LoginDatos,
  RecuperarRespuesta,
  RegistroDatos,
  RestablecerDatos,
  SesionRespuesta,
  Usuario,
  ValidarTokenRespuesta,
} from '@/types'

export const authApi = {
  ingresar: (datos: LoginDatos) => api.post<SesionRespuesta>('/auth/login', datos).then((r) => r.data),

  registrar: (datos: RegistroDatos) => api.post<SesionRespuesta>('/auth/registro', datos).then((r) => r.data),

  ingresarConGoogle: (credencial: string) =>
    api.post<SesionRespuesta>('/auth/google', { credencial }).then((r) => r.data),

  yo: () => api.get<Usuario>('/auth/yo').then((r) => r.data),

  recuperar: (correo: string) =>
    api.post<RecuperarRespuesta>('/auth/recuperar', { correo }).then((r) => r.data),

  restablecer: (datos: RestablecerDatos) =>
    api.post<SesionRespuesta>('/auth/restablecer', datos).then((r) => r.data),

  validarToken: (token: string) =>
    api
      .get<ValidarTokenRespuesta>('/auth/recuperar/validar', { params: { token } })
      .then((r) => r.data),
}
