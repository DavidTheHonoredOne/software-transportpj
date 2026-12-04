import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { adminApi } from '@/api/admin'
import { enBogota } from '@/lib/fechas'
import type {
  BusDatos,
  ConductorDatos,
  DetallesCruce,
  ProgramarViajeDatos,
  RutaDatos,
} from '@/types'

export const adminKeys = {
  rutas: ['admin', 'rutas'] as const,
  buses: ['admin', 'buses'] as const,
  conductores: ['admin', 'conductores'] as const,
  viajes: (fecha: string) => ['admin', 'viajes', fecha] as const,
}

export function useRutasAdmin() {
  return useQuery({
    queryKey: adminKeys.rutas,
    queryFn: adminApi.listarRutas,
  })
}

export function useBusesAdmin() {
  return useQuery({
    queryKey: adminKeys.buses,
    queryFn: adminApi.listarBuses,
  })
}

export function useConductoresAdmin() {
  return useQuery({
    queryKey: adminKeys.conductores,
    queryFn: adminApi.listarConductores,
  })
}

export function useViajesAdmin(fecha: string) {
  return useQuery({
    queryKey: adminKeys.viajes(fecha),
    queryFn: () => adminApi.listarViajes(fecha),
    enabled: Boolean(fecha),
  })
}

export function useCrearRuta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (datos: RutaDatos) => adminApi.crearRuta(datos),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.rutas })
      void qc.invalidateQueries({ queryKey: ['rutas'] })
      void qc.invalidateQueries({ queryKey: ['ciudades'] })
    },
  })
}

export function useActualizarRuta() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, datos }: { id: string; datos: RutaDatos }) => adminApi.actualizarRuta(id, datos),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.rutas })
      void qc.invalidateQueries({ queryKey: ['rutas'] })
      void qc.invalidateQueries({ queryKey: ['ciudades'] })
    },
  })
}

export function useCrearBus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (datos: BusDatos) => adminApi.crearBus(datos),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.buses })
    },
  })
}

export function useCrearConductor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (datos: ConductorDatos) => adminApi.crearConductor(datos),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.conductores })
    },
  })
}

export function useProgramarViaje() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (datos: ProgramarViajeDatos) => adminApi.programarViaje(datos),
    onSuccess: (_viaje, variables) => {
      void qc.invalidateQueries({ queryKey: adminKeys.viajes(variables.fecha) })
      void qc.invalidateQueries({ queryKey: adminKeys.buses })
      void qc.invalidateQueries({ queryKey: adminKeys.conductores })
      void qc.invalidateQueries({ queryKey: ['viajes'] })
      void qc.invalidateQueries({ queryKey: ['disponibilidad'] })
    },
  })
}

/** Convierte "h:mm" (ej. "2:15") o minutos enteros ("135") a minutos positivos. */
export function parsearDuracionMin(valor: string): number | null {
  const limpio = valor.trim()
  if (!limpio) return null
  const matchHora = /^(\d{1,2}):(\d{1,2})$/.exec(limpio)
  if (matchHora) {
    const horas = Number(matchHora[1])
    const minutos = Number(matchHora[2])
    if (minutos >= 60) return null
    const total = horas * 60 + minutos
    return total > 0 ? total : null
  }
  if (/^\d+$/.test(limpio)) {
    const total = Number(limpio)
    return total > 0 ? total : null
  }
  return null
}

/** Formatea minutos a "h:mm" (ej. 135 -> "2:15"). */
export function formatearDuracionInput(minutos: number): string {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return `${h}:${String(m).padStart(2, '0')}`
}

export function esDetallesCruce(detalles: unknown): detalles is DetallesCruce {
  if (!detalles || typeof detalles !== 'object') return false
  const d = detalles as Partial<DetallesCruce>
  return (
    Boolean(d.conflicto && typeof d.conflicto.viajeId === 'string') &&
    Array.isArray(d.busesLibres) &&
    Array.isArray(d.conductoresLibres)
  )
}

export function minutosDesdeMedianoche(iso: string): number {
  const d = enBogota(iso)
  return d.hour() * 60 + d.minute()
}

export function intervaloViajeMinutos(salidaIso: string, llegadaIso: string): { inicio: number; fin: number } {
  const salida = enBogota(salidaIso)
  const llegada = enBogota(llegadaIso)
  const inicio = salida.hour() * 60 + salida.minute()
  const duracion = Math.max(0, llegada.diff(salida, 'minute'))
  return { inicio, fin: inicio + duracion }
}

export function seSolapan(aInicio: number, aFin: number, bInicio: number, bFin: number): boolean {
  return aInicio < bFin && bInicio < aFin
}
