import type { ReactNode } from 'react'
import { Icono } from '@/components/Icono'
import { Logo } from '@/components/Logo'
import { LogoGoogle } from './LogoGoogle'

const beneficios: { titulo: string; texto: string; icono: ReactNode }[] = [
  {
    titulo: 'Compra más rápido',
    texto: 'Tus datos quedan guardados para la próxima.',
    icono: <Icono nombre="reloj" tamano={20} />,
  },
  {
    titulo: 'Todos tus tiquetes en un lugar',
    texto: 'Encuéntralos en Mis tiquetes, con su QR.',
    icono: <Icono nombre="bus" tamano={20} />,
  },
  {
    titulo: 'Cancela cuando lo necesites',
    texto: 'Ves el reembolso antes de confirmar.',
    icono: <Icono nombre="reembolso" tamano={20} />,
  },
  {
    titulo: 'Entra con Google',
    texto: 'Sin recordar otra contraseña.',
    icono: <LogoGoogle />,
  },
]

/** Línea de ruta decorativa al pie del panel azul. */
function RutaDecorativa() {
  const camino = 'M-20 210 C 80 200, 120 120, 210 110 S 330 90, 380 50 S 470 10, 540 0'
  return (
    <svg
      viewBox="0 0 520 230"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[230px] w-full"
      aria-hidden="true"
    >
      <path d={camino} fill="none" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="26" strokeLinecap="round" />
      <path
        d={camino}
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.45"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="1 13"
      />
      <circle cx="210" cy="110" r="8" fill="#1d4ed8" stroke="#ffffff" strokeWidth="4" />
      <circle cx="380" cy="50" r="11" fill="#1d4ed8" stroke="#f97316" strokeWidth="5" />
    </svg>
  )
}

/** Columna azul de "Crear cuenta" con los beneficios de tener cuenta. */
export function PanelRegistro() {
  return (
    <aside className="relative hidden flex-col overflow-hidden bg-azul px-[50px] pt-12 pb-14 lg:flex">
      <div
        className="pointer-events-none absolute -top-40 -right-40 size-[460px] rounded-full bg-white/10 blur-3xl"
        aria-hidden="true"
      />
      <RutaDecorativa />
      <div className="relative">
        <Logo tono="claro" />
      </div>

      <div className="relative my-auto py-10">
        <p className="text-xs font-extrabold tracking-[0.14em] text-white/70 uppercase">
          Beneficios de tu cuenta
        </p>
        <h1 className="mt-3 text-[40px] leading-[1.15] font-extrabold tracking-tight text-balance text-white">
          Tu cuenta, tus&nbsp;viajes
        </h1>
        <p className="mt-3 max-w-[400px] text-base leading-relaxed text-white/80">
          Crea tu cuenta gratis y lleva todo tu viaje en un solo lugar.
        </p>

        <ul className="mt-8 flex max-w-[440px] flex-col gap-3">
          {beneficios.map((b) => (
            <li
              key={b.titulo}
              className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15"
            >
              <span
                className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-azul shadow-sm"
                aria-hidden="true"
              >
                {b.icono}
              </span>
              <div>
                <p className="text-base font-bold text-white">{b.titulo}</p>
                <p className="text-sm text-white/75">{b.texto}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative flex items-center gap-2 text-sm font-semibold text-white/85">
        <span className="flex size-5 items-center justify-center rounded-full bg-white/20" aria-hidden="true">
          <Icono nombre="check" tamano={12} />
        </span>
        Crear tu cuenta es gratis.
      </p>
    </aside>
  )
}
