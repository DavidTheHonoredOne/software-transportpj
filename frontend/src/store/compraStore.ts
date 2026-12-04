import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type { Pasajero, Reserva } from '@/types'

interface CompraEstado {
  /** Reserva activa (sillas apartadas). Una sola compra en curso a la vez. */
  reserva: Reserva | null
  /** Datos de pasajeros escritos en "Sillas y pasajeros", uno por silla. */
  pasajeros: Pasajero[]
  guardarReserva: (reserva: Reserva) => void
  guardarPasajeros: (pasajeros: Pasajero[]) => void
  limpiar: () => void
}

/** Compra en curso. Vive en sessionStorage para sobrevivir a una recarga de la pestaña. */
export const useCompraStore = create<CompraEstado>()(
  persist(
    (set) => ({
      reserva: null,
      pasajeros: [],
      guardarReserva: (reserva) => set({ reserva }),
      guardarPasajeros: (pasajeros) => set({ pasajeros }),
      limpiar: () => set({ reserva: null, pasajeros: [] }),
    }),
    { name: 'kamino.compra', storage: createJSONStorage(() => sessionStorage) },
  ),
)
