import type { ReactNode } from 'react'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Modal } from '@/components/Modal'

interface ModalConfirmarProps {
  abierto: boolean
  titulo: string
  children: ReactNode
  textoConfirmar: string
  textoVolver?: string
  peligro?: boolean
  procesando?: boolean
  error?: string | null
  onConfirmar: () => void
  onCerrar: () => void
}

/** Confirmación de una acción del admin (cancelar viaje, eliminar bus…). */
export function ModalConfirmar({
  abierto,
  titulo,
  children,
  textoConfirmar,
  textoVolver = 'No, volver',
  peligro = true,
  procesando = false,
  error,
  onConfirmar,
  onCerrar,
}: ModalConfirmarProps) {
  return (
    <Modal abierto={abierto} titulo={titulo} onCerrar={onCerrar} bloqueado={procesando}>
      <div className="mt-3 text-[15px] text-gris">{children}</div>
      {error && (
        <Aviso className="mt-4" titulo="No se pudo completar">
          {error}
        </Aviso>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Boton variante="secundario" onClick={onCerrar} disabled={procesando}>
          {textoVolver}
        </Boton>
        <Boton variante={peligro ? 'peligro' : 'primario'} onClick={onConfirmar} cargando={procesando}>
          {textoConfirmar}
        </Boton>
      </div>
    </Modal>
  )
}
