export type Rol = 'cliente' | 'admin'

export type TipoDocumento = 'CC' | 'CE' | 'TI' | 'PA'

export interface Usuario {
  id: string
  nombres: string
  apellidos: string
  correo: string
  tipoDocumento: TipoDocumento
  numeroDocumento: string
  celular: string
  rol: Rol
}

export interface SesionRespuesta {
  token: string
  usuario: Usuario
}

export interface LoginDatos {
  correo: string
  contrasena: string
}

export interface RegistroDatos {
  nombres: string
  apellidos: string
  tipoDocumento: TipoDocumento
  numeroDocumento: string
  correo: string
  celular: string
  contrasena: string
  aceptaTerminos: true
}

export interface RecuperarRespuesta {
  correoEnmascarado: string
  venceEnMinutos: number
}

export interface RestablecerDatos {
  token: string
  contrasena: string
}

export interface ValidarTokenRespuesta {
  valido: boolean
  motivo: 'VALIDO' | 'USADO' | 'EXPIRADO' | 'INVALIDO'
  mensaje: string
}
