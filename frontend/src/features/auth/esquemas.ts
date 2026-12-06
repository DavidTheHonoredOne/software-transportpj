import { z } from 'zod'
import { contrasenaCumple } from './contrasena'

const correo = z.email({ error: 'Escribe un correo válido.' }).max(150, { error: 'Máximo 150 caracteres.' })

const contrasenaNueva = z
  .string()
  .max(128, { error: 'Máximo 128 caracteres.' })
  .refine(contrasenaCumple, { error: 'Debe tener 8 caracteres, una mayúscula y un número.' })

export const esquemaIngreso = z.object({
  correo,
  contrasena: z.string().min(1, { error: 'Escribe tu contraseña.' }),
  recordar: z.boolean(),
})
export type DatosIngreso = z.infer<typeof esquemaIngreso>

export const tiposDocumento = [
  { valor: 'CC', texto: 'Cédula de ciudadanía' },
  { valor: 'CE', texto: 'Cédula de extranjería' },
  { valor: 'TI', texto: 'Tarjeta de identidad' },
  { valor: 'PA', texto: 'Pasaporte' },
] as const

export const esquemaRegistro = z
  .object({
    nombres: z.string().trim().min(2, { error: 'Escribe tus nombres.' }).max(100, { error: 'Máximo 100 caracteres.' }),
    apellidos: z
      .string()
      .trim()
      .min(2, { error: 'Escribe tus apellidos.' })
      .max(100, { error: 'Máximo 100 caracteres.' }),
    tipoDocumento: z.enum(['CC', 'CE', 'TI', 'PA']),
    numeroDocumento: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{5,15}$/, { error: 'Entre 5 y 15 letras o números, sin puntos.' }),
    correo,
    celular: z
      .string()
      .transform((v) => v.replace(/\s/g, ''))
      .pipe(z.string().regex(/^3\d{9}$/, { error: 'Celular de 10 dígitos que empiece por 3.' })),
    contrasena: contrasenaNueva,
    confirmar: z.string(),
    aceptaTerminos: z.boolean().refine((v) => v, { error: 'Debes aceptar para crear la cuenta.' }),
  })
  .refine((d) => d.contrasena === d.confirmar, {
    error: 'Las contraseñas no coinciden.',
    path: ['confirmar'],
  })
export type DatosRegistroEntrada = z.input<typeof esquemaRegistro>
export type DatosRegistro = z.output<typeof esquemaRegistro>

export const esquemaCorreo = z.object({ correo })
export type DatosCorreo = z.infer<typeof esquemaCorreo>

export const esquemaNuevaContrasena = z
  .object({ contrasena: contrasenaNueva, confirmar: z.string() })
  .refine((d) => d.contrasena === d.confirmar, {
    error: 'Las contraseñas no coinciden.',
    path: ['confirmar'],
  })
export type DatosNuevaContrasena = z.infer<typeof esquemaNuevaContrasena>
