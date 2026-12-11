import { Icono } from '@/components/Icono'

export function EncabezadoAprobado({ compraId }: { compraId: string }) {
  return (
    <header className="flex items-center gap-4">
      <span className="check-animado flex motion-reduce:animate-none size-[88px] shrink-0 items-center justify-center rounded-full bg-[#d1fadf]">
        <span className="flex size-[68px] items-center justify-center rounded-full bg-[#17b26a] text-white">
          <Icono nombre="check" tamano={34} strokeWidth={3} />
        </span>
      </span>
      <div>
        <h1 className="text-[30px] leading-tight font-bold text-oscuro">¡Pago aprobado! Ya tienes tus tiquetes</h1>
        <p className="mt-1 text-[15px] text-gris">Compra N.º {compraId} · Enviamos una copia a tu correo.</p>
      </div>
    </header>
  )
}
