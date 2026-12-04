import { Boton } from '@/components/Boton'
import { Modal } from '@/components/Modal'
import { config } from '@/config'
import { formatearSilla } from '@/lib/formato'
import { AnilloTiempo } from './AnilloTiempo'

interface ModalReservaExpiradaProps {
  abierto: boolean
  sillas: number[]
  onElegirDeNuevo: () => void
}

function listar(sillas: number[]) {
  const t = sillas.map(formatearSilla)
  if (t.length <= 1) return t.join('')
  return `${t.slice(0, -1).join(', ')} y ${t.at(-1)}`
}

/** Flujo alterno: se acabaron los minutos → sillas liberadas, sin cobro. */
export function ModalReservaExpirada({ abierto, sillas, onElegirDeNuevo }: ModalReservaExpiradaProps) {
  return (
    <Modal
      abierto={abierto}
      onCerrar={onElegirDeNuevo}
      bloqueado
      titulo="Se acabó el tiempo"
      ilustracion={<AnilloTiempo />}
    >
      <p className="mt-3 text-[15px] leading-relaxed text-gris">
        Pasaron los {config.reservaMinutos.toLocaleString('es-CO')} minutos y liberamos{' '}
        {sillas.length === 1 ? 'tu silla' : 'tus sillas'} {listar(sillas)}.
        <br />
        No se hizo ningún cobro.
      </p>
      <Boton anchoCompleto className="mt-6" onClick={onElegirDeNuevo}>
        Elegir sillas de nuevo
      </Boton>
    </Modal>
  )
}
