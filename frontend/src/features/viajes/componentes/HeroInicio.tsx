import { useSesionStore } from '@/store/sesionStore'
import { Contenedor } from '@/components/Contenedor'

/** Franja oscura con saludo y una carretera decorativa. */
export function HeroInicio() {
  const nombre = useSesionStore((s) => s.usuario?.nombres.split(' ')[0])

  return (
    <section className="relative h-[280px] overflow-hidden bg-oscuro">
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1334 280"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path
          id="carretera-hero"
          d="M-20 232 C 260 240, 420 175, 640 150 S 960 70, 1140 62 S 1300 40, 1360 10"
          fill="none"
          stroke="#1d2939"
          strokeWidth="28"
        />
        <path
          d="M-20 232 C 260 240, 420 175, 640 150 S 960 70, 1140 62 S 1300 40, 1360 10"
          fill="none"
          stroke="#3b82f6"
          strokeWidth="2.5"
          strokeDasharray="9 11"
        />
        <ellipse cx="1112" cy="63" rx="13" ry="9" fill="#101828" stroke="#F97316" strokeWidth="4.5" />
      </svg>
      <Contenedor className="relative pt-[72px]">
        <p className="text-sm font-bold tracking-[0.12em] text-[#84adff] uppercase">
          Hola, {nombre ?? 'viajero'}
        </p>
        <h1 className="mt-3 text-[40px] leading-tight font-extrabold tracking-tight text-white md:text-[52px]">
          ¿Para dónde vamos hoy?
        </h1>
      </Contenedor>
    </section>
  )
}
