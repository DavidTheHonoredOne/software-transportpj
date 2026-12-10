import { useState } from 'react'
import { config } from '@/config'

/** Solo con mocks: explica cómo simular los pagos rechazados. */
export function AyudaPagoFallido() {
  const [abierta, setAbierta] = useState(false)
  if (!config.usarMocks) return null
  return (
    <div className="mt-4 text-center text-sm">
      <button type="button" onClick={() => setAbierta((v) => !v)} className="text-[#84adff] hover:underline" aria-expanded={abierta}>
        Ver qué pasa si el pago falla →
      </button>
      {abierta && (
        <p className="mt-2 rounded-campo bg-oscuro-2 p-3 text-left text-[13px] leading-relaxed text-[#d0d5dd]">
          Datos de prueba: una tarjeta que termine en <b className="text-white">0000</b> es rechazada. Con PSE, el
          banco <b className="text-white">«Banco de pruebas (rechaza)»</b> rechaza después de la espera; cualquier
          otro aprueba.
        </p>
      )}
    </div>
  )
}
