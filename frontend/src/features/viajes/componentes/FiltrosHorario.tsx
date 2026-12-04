import { Casilla } from '@/components/Casilla'
import { franjas, type Franja } from '../franjas'

interface FiltrosHorarioProps {
  seleccionadas: Franja[]
  onCambiarFranja: (franja: Franja, activa: boolean) => void
  ocultarAgotados: boolean
  onOcultarAgotados: (valor: boolean) => void
}

export function FiltrosHorario({
  seleccionadas,
  onCambiarFranja,
  ocultarAgotados,
  onOcultarAgotados,
}: FiltrosHorarioProps) {
  return (
    <aside className="rounded-tarjeta border border-borde bg-white p-5" aria-label="Filtros">
      <h2 className="text-[17px] font-bold text-oscuro">Filtrar</h2>
      <fieldset className="mt-4">
        <legend className="text-[13px] font-bold tracking-wide text-gris uppercase">Hora de salida</legend>
        <div className="mt-2 flex flex-col gap-3">
          {franjas.map((f) => (
            <Casilla
              key={f.id}
              etiqueta={f.texto}
              checked={seleccionadas.includes(f.id)}
              onChange={(e) => onCambiarFranja(f.id, e.target.checked)}
              className="text-sm text-oscuro xl:text-[15px]"
            />
          ))}
        </div>
      </fieldset>
      <hr className="my-5 border-borde" />
      <label className="flex cursor-pointer items-center justify-between gap-3 text-[15px] text-oscuro">
        Ocultar agotados
        <input
          type="checkbox"
          className="size-5 cursor-pointer accent-azul"
          checked={ocultarAgotados}
          onChange={(e) => onOcultarAgotados(e.target.checked)}
        />
      </label>
    </aside>
  )
}
