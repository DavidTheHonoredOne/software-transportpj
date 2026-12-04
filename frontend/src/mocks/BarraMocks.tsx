import { useState } from 'react'

interface BarraMocksProps {
  onReiniciar: () => void
}

/** Herramienta de desarrollo: solo se monta cuando VITE_USE_MOCKS=true (ver mocks/browser.ts). */
export function BarraMocks({ onReiniciar }: BarraMocksProps) {
  const [confirmando, setConfirmando] = useState(false)

  return (
    <div className="no-imprimir fixed bottom-4 left-4 z-[60] flex items-center gap-2 rounded-full bg-oscuro py-1.5 pr-1.5 pl-4 text-xs text-white shadow-flotante">
      <span className="font-semibold">
        <span className="mr-1.5 inline-block size-2 rounded-full bg-naranja" aria-hidden="true" />
        Datos de prueba (MSW)
      </span>
      {confirmando ? (
        <>
          <button type="button" onClick={onReiniciar} className="rounded-full bg-rojo px-3 py-1.5 font-bold">
            Sí, reiniciar
          </button>
          <button type="button" onClick={() => setConfirmando(false)} className="rounded-full px-2 py-1.5 font-bold">
            No
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmando(true)}
          className="rounded-full bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
        >
          Reiniciar datos
        </button>
      )}
    </div>
  )
}
