import { Boton } from '@/components/Boton'
import { Icono } from '@/components/Icono'
import { formatearReloj } from '../hooks/useSegundosRestantes'

interface PagoRechazadoProps {
  mensaje?: string
  segundos: number
  onReintentar: () => void
  onOtroMetodo: () => void
}

/** Flujo alterno: el banco no aprobó; se puede reintentar mientras quede tiempo. */
export function PagoRechazado({ mensaje, segundos, onReintentar, onOtroMetodo }: PagoRechazadoProps) {
  return (
    <div role="alert" className="mx-auto max-w-[420px] py-6">
      <div className="flex items-center gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-rojo-claro text-rojo">
          <Icono nombre="x" tamano={26} strokeWidth={2.5} />
        </span>
        <h2 className="text-[22px] font-bold text-oscuro">Tu banco no aprobó el pago</h2>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-gris">
        {mensaje ?? 'Puede ser saldo insuficiente o datos incorrectos.'}
        <br />
        Tus sillas siguen apartadas por <b className="text-[#c4320a]">{formatearReloj(segundos)}</b>.
      </p>
      <div className="mt-5 flex flex-col gap-3">
        <Boton anchoCompleto onClick={onReintentar}>
          Intentar otra vez
        </Boton>
        <Boton variante="secundario" anchoCompleto onClick={onOtroMetodo}>
          Usar otro método
        </Boton>
      </div>
    </div>
  )
}
