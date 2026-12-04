/** Flujo alterno (PSE): la pasarela aún no confirma el pago. */
export function PagoPendiente() {
  return (
    <div role="status" aria-live="polite" className="py-14 text-center">
      <div className="flex justify-center gap-2" aria-hidden="true">
        <span className="size-3.5 animate-bounce rounded-full bg-azul [animation-delay:-0.3s]" />
        <span className="size-3.5 animate-bounce rounded-full bg-[#84adff] [animation-delay:-0.15s]" />
        <span className="size-3.5 animate-bounce rounded-full bg-[#d1e0ff]" />
      </div>
      <h2 className="mt-6 text-[22px] font-bold text-oscuro">Esperando a tu banco</h2>
      <p className="mx-auto mt-3 max-w-[340px] text-[15px] leading-relaxed text-gris">
        La pasarela está confirmando el pago. No cierres esta página.
      </p>
    </div>
  )
}
