import { Boton } from '@/components/Boton'
import { BotonEnlace } from '@/components/BotonEnlace'
import { Modal } from '@/components/Modal'
import type { ContenidoErrorEstado } from '../errorEstado'

interface ModalErrorEstadoProps {
  /** null: cerrado */
  contenido: ContenidoErrorEstado | null
  onCerrar: () => void
}

/** Explica por qué el servidor rechazó el cambio de estado de un bus o un conductor. */
export function ModalErrorEstado({ contenido, onCerrar }: ModalErrorEstadoProps) {
  return (
    <Modal abierto={contenido !== null} titulo={contenido?.titulo ?? ''} onCerrar={onCerrar}>
      <p className="mt-3 text-[15px] text-gris">{contenido?.texto}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        {contenido?.verViajes && (
          <BotonEnlace to="/admin/viajes" variante="secundario">
            Ver sus viajes
          </BotonEnlace>
        )}
        <Boton onClick={onCerrar}>Entendido</Boton>
      </div>
    </Modal>
  )
}
