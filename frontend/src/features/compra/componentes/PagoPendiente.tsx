import type { ReactNode } from 'react'

interface PagoPendienteProps {
  nota?: ReactNode
}

/** Flujo alterno (PSE): la pasarela aún no confirma el pago. */
export function PagoPendiente({ nota }: PagoPendienteProps = {}) {
  return (
    <div role="status" aria-live="polite" className={nota ? 'pt-10 pb-7 text-center' : 'py-14 text-center'}>
      <div className="flex justify-center gap-2" aria-hidden="true">
        <span className="size-3.5 animate-bounce rounded-full bg-azul [animation-delay:-0.3s]" />
        <span className="size-3.5 animate-bounce rounded-full bg-[#84adff] [animation-delay:-0.15s]" />
        <span className="size-3.5 animate-bounce rounded-full bg-[#d1e0ff]" />
      </div>
      <h2 className="mt-6 text-[22px] font-bold text-oscuro">Esperando a tu banco</h2>
      <p className="mx-auto mt-3 max-w-[340px] text-[15px] leading-relaxed text-gris">
        La pasarela está confirmando el pago. No cierres esta página.
      </p>
      {nota && (
        <p className="mx-auto mt-2.5 max-w-[380px] text-xs leading-relaxed text-gris">
          {nota}
        </p>
      )}
    </div>
  )
}
