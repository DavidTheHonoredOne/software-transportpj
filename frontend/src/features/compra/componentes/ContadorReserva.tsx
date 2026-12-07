import { config } from '@/config'
import { formatearReloj } from '../hooks/useSegundosRestantes'

interface ContadorReservaProps {
  segundos: number | null
  etiqueta?: string
}

/** Caja oscura "Reserva activa 8:54" (regla 2: contador visible de 10:00). */
export function ContadorReserva({ segundos, etiqueta = 'Reserva activa' }: ContadorReservaProps) {
  const activa = segundos !== null
  const urgente = activa && segundos <= 60
  const aviso = activa && segundos <= 120
  return (
    <div className="flex items-center justify-between rounded-campo bg-oscuro-2 px-4 py-4">
      <span className="text-sm text-[#d0d5dd]">{activa ? etiqueta : 'Elige tus sillas'}</span>
      <span
        role="timer"
        aria-live={urgente ? 'assertive' : 'off'}
        aria-label={activa ? `Quedan ${formatearReloj(segundos)} minutos de reserva` : 'Reserva sin iniciar'}
        className={`text-[28px] leading-none font-extrabold tabular-nums transition-colors duration-200 ${
          !activa
            ? 'text-white/30'
            : urgente
              ? 'pulso-suave text-[#f97066]'
              : aviso
                ? 'pulso-suave text-naranja'
                : 'text-[#fdb67b]'
        }`}
      >
        {formatearReloj(activa ? segundos : config.reservaMinutos * 60)}
      </span>
    </div>
  )
}
