import { useSesionStore } from '@/store/sesionStore'
import { Contenedor } from '@/components/Contenedor'

const TRAZO = 'M-40 352 C 220 352, 420 300, 640 262 S 860 214, 900 212 S 1120 150, 1180 110 S 1380 44, 1480 18'

/**
 * Portada oscura con la ruta punteada de fondo.
 * El círculo intermedio (x≈900) queda a la derecha del título en pantallas medianas y grandes.
 */
export function HeroInicio() {
  const nombre = useSesionStore((s) => s.usuario?.nombres.split(' ')[0])

  return (
    <section className="relative h-[400px] overflow-hidden bg-oscuro">
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1440 400"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path d={TRAZO} fill="none" stroke="#1d2939" strokeWidth="30" strokeLinecap="round" />
        <path d={TRAZO} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeDasharray="9 11" />
        <circle cx="900" cy="212" r="8" fill="#101828" stroke="#ffffff" strokeWidth="3.5" />
        <circle cx="1180" cy="110" r="10" fill="#101828" stroke="#F97316" strokeWidth="4.5" />
      </svg>
      <Contenedor className="relative pt-[68px]">
        <p className="text-sm font-bold tracking-[0.12em] text-[#84adff] uppercase">
          Hola, {nombre ?? 'viajero'}
        </p>
        <h1 className="mt-3 max-w-[640px] text-[40px] leading-tight font-extrabold tracking-tight text-white md:text-[52px]">
          ¿Para dónde vamos hoy?
        </h1>
        <p className="mt-3 max-w-[640px] text-lg text-[#d0d5dd]">Compra tu tiquete intermunicipal en minutos.</p>
      </Contenedor>
    </section>
  )
}
