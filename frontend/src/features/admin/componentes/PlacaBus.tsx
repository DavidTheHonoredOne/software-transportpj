/** Placa amarilla como en los buses de servicio público. */
export function PlacaBus({ placa }: { placa: string }) {
  return (
    <span className="inline-block rounded-md border border-[#a16207] bg-[#fde68a] px-1.5 py-px font-mono text-[11px] font-extrabold tracking-wide text-oscuro">
      {placa}
    </span>
  )
}
