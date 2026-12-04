import { useEffect, useState } from 'react'

interface Correo {
  correo: string
  enlace: string
}

/**
 * "Bandeja de entrada" de los mocks: cuando un handler simula el envío de un correo
 * (p. ej. recuperar contraseña) muestra el enlace que llegaría al usuario.
 */
export function CorreoSimulado() {
  const [correo, setCorreo] = useState<Correo | null>(null)

  useEffect(() => {
    const alRecibir = (e: Event) => setCorreo((e as CustomEvent<Correo>).detail)
    window.addEventListener('kamino:correo-simulado', alRecibir)
    return () => window.removeEventListener('kamino:correo-simulado', alRecibir)
  }, [])

  if (!correo) return null

  return (
    <div className="no-imprimir fixed right-4 bottom-4 z-[60] w-[320px] rounded-[16px] bg-oscuro p-4 text-sm text-white shadow-flotante">
      <p className="text-xs font-bold tracking-wider text-naranja">CORREO SIMULADO</p>
      <p className="mt-1 text-[#d0d5dd]">
        Para <b className="text-white">{correo.correo}</b>: enlace para crear una contraseña nueva.
      </p>
      <div className="mt-3 flex gap-2">
        <a
          href={correo.enlace}
          className="rounded-full bg-azul px-3 py-1.5 text-xs font-bold hover:bg-[#1e40af]"
          onClick={() => setCorreo(null)}
        >
          Abrir enlace
        </a>
        <button type="button" onClick={() => setCorreo(null)} className="rounded-full px-3 py-1.5 text-xs font-bold">
          Cerrar
        </button>
      </div>
    </div>
  )
}
