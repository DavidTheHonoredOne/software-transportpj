import { Logo } from '@/components/Logo'
import { IlustracionCarretera } from './IlustracionCarretera'

/** Mitad izquierda oscura de "Ingresar". */
export function PanelIngreso() {
  return (
    <aside className="hidden flex-col justify-between bg-oscuro px-[50px] pt-12 pb-16 lg:flex">
      <Logo tono="claro" />
      <IlustracionCarretera />
      <div>
        <h1 className="text-[40px] leading-[1.15] font-extrabold tracking-tight text-white">
          Tu silla te espera
          <br />
          al otro lado de la montaña.
        </h1>
        <p className="mt-5 max-w-[430px] text-[17px] leading-relaxed text-[#d0d5dd]">
          Busca tu ruta, elige tu silla y paga en línea con tarjeta o PSE.
        </p>
      </div>
    </aside>
  )
}
