import { z } from 'zod'
import { dayjs } from '@/lib/fechas'

export const esquemaPasajeros = z.object({
  pasajeros: z.array(
    z.object({
      silla: z.number(),
      nombre: z
        .string()
        .trim()
        .min(3, { error: 'Escribe el nombre completo.' })
        .max(150, { error: 'Máximo 150 caracteres.' }),
      documento: z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9]{5,15}$/, { error: 'Entre 5 y 15 letras o números, sin puntos.' }),
    }),
  ),
})
export type DatosPasajeros = z.infer<typeof esquemaPasajeros>

const soloDigitos = (v: string) => v.replace(/\D/g, '')

export const esquemaTarjeta = z.object({
  numero: z
    .string()
    .refine((v) => /^\d{13,19}$/.test(soloDigitos(v)), { error: 'Escribe los 13 a 19 dígitos de la tarjeta.' }),
  nombre: z
    .string()
    .trim()
    .min(3, { error: 'Escribe el nombre como aparece en la tarjeta.' })
    .max(100, { error: 'Máximo 100 caracteres.' }),
  vence: z
    .string()
    .regex(/^(0[1-9]|1[0-2])\/\d{2}$/, { error: 'Usa el formato MM/AA.' })
    .refine(
      (v) => {
        const [mes, anio] = v.split('/').map(Number)
        return !dayjs(`20${anio}-${String(mes).padStart(2, '0')}-01`).endOf('month').isBefore(dayjs())
      },
      { error: 'La tarjeta está vencida.' },
    ),
  cvv: z.string().regex(/^\d{3,4}$/, { error: '3 o 4 dígitos.' }),
  cuotas: z.number().int().min(1).max(36),
})
export type DatosTarjetaForm = z.infer<typeof esquemaTarjeta>

export const esquemaPse = z.object({
  banco: z.string().min(1, { error: 'Elige tu banco.' }),
  tipoPersona: z.enum(['natural', 'juridica']),
})
export type DatosPseForm = z.infer<typeof esquemaPse>
