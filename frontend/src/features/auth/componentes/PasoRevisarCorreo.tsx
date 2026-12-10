import { Icono } from '@/components/Icono'
import { useCuentaRegresiva } from '../hooks/useCuentaRegresiva'

const ESPERA_REENVIO_S = 45

interface PasoRevisarCorreoProps {
  correoEnmascarado: string | null
  venceEnMinutos: number
  reenviando: boolean
  onReenviar: () => void
}

export function PasoRevisarCorreo({
  correoEnmascarado,
  venceEnMinutos,
  reenviando,
  onReenviar,
}: PasoRevisarCorreoProps) {
  const restantes = useCuentaRegresiva(ESPERA_REENVIO_S)
  const reloj = `${Math.floor(restantes / 60)}:${String(restantes % 60).padStart(2, '0')}`

  return (
    <div className="text-center">
      <span className="mx-auto flex size-20 items-center justify-center rounded-full bg-azul-claro text-azul">
        <Icono nombre="correo" tamano={32} />
      </span>
      <h2 className="mt-5 text-[22px] font-bold text-oscuro">Revisa tu correo</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-gris" aria-live="polite">
        {correoEnmascarado ? (
          <>
            Enviamos el enlace a <b className="text-oscuro">{correoEnmascarado}</b>.
            <br />
            Vence en {venceEnMinutos} minutos.
          </>
        ) : (
          <>Te llegará un enlace que vence en {venceEnMinutos} minutos.</>
        )}
      </p>
      {correoEnmascarado && (
        <p className="mt-5 text-sm text-gris">
          ¿No llegó? Revisa spam o{' '}
          {restantes > 0 ? (
            <span className="font-bold text-azul">reenviar en {reloj}</span>
          ) : (
            <button
              type="button"
              onClick={onReenviar}
              disabled={reenviando}
              className="font-bold text-azul hover:underline disabled:text-gris-claro"
            >
              {reenviando ? 'reenviando…' : 'reenviar ahora'}
            </button>
          )}
        </p>
      )}
    </div>
  )
}
