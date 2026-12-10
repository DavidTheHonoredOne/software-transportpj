import { z } from 'zod'
import { dayjs, hoyIso } from '@/lib/fechas'

export const esquemaBusqueda = z
  .object({
    origen: z.string().min(1, { error: 'Elige el origen.' }),
    destino: z.string().min(1, { error: 'Elige el destino.' }),
    fecha: z
      .string()
      .min(1, { error: 'Elige la fecha.' })
      .refine((f) => !dayjs(f).isBefore(hoyIso(), 'day'), { error: 'La fecha no puede ser pasada.' }),
  })
  .refine((d) => d.origen !== d.destino, { error: 'El destino debe ser distinto del origen.', path: ['destino'] })

export type DatosBusqueda = z.infer<typeof esquemaBusqueda>
