export type TonoEstado = 'azul' | 'naranja' | 'verde' | 'gris' | 'rojo' | 'ambar'

const tonos: Record<TonoEstado, { fondo: string; punto: string }> = {
  azul: { fondo: 'bg-azul-claro text-azul', punto: 'bg-azul' },
  naranja: { fondo: 'bg-naranja-claro text-[#c4320a]', punto: 'bg-[#e04f16]' },
  verde: { fondo: 'bg-verde-claro text-verde', punto: 'bg-verde' },
  gris: { fondo: 'bg-[#f2f4f7] text-gris', punto: 'bg-gris' },
  rojo: { fondo: 'bg-rojo-claro text-rojo', punto: 'bg-rojo' },
  ambar: { fondo: 'bg-[#fef0c7] text-[#93370d]', punto: 'bg-[#dc6803]' },
}

/** Pastilla de estado con punto de color: "● Programado". */
export function InsigniaEstado({ tono, texto }: { tono: TonoEstado; texto: string }) {
  const t = tonos[tono]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${t.fondo}`}>
      <span className={`size-1.5 rounded-full ${t.punto}`} aria-hidden="true" />
      {texto}
    </span>
  )
}
