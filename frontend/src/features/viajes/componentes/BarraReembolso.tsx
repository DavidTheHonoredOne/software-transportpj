const tramos = [
  { porcentaje: '90 %', texto: 'Más de 24 h antes', clases: 'flex-[2] bg-white text-azul' },
  { porcentaje: '50 %', texto: 'Entre 24 h y 2 h', clases: 'flex-[1.3] bg-[#84adff] text-oscuro' },
  { porcentaje: '0 %', texto: 'Menos de 2 h', clases: 'flex-1 bg-[#528bff] text-white' },
]

/** Reembolso según la anticipación a la salida (regla 4 del negocio). */
export function BarraReembolso() {
  return (
    <div className="rounded-campo bg-white/10 p-3">
      <ul className="flex gap-1.5" aria-label="Reembolso según la anticipación a la salida">
        {tramos.map((t) => (
          <li key={t.porcentaje} className={`min-w-0 rounded-lg px-2.5 py-2 ${t.clases}`}>
            <p className="text-lg leading-tight font-extrabold">{t.porcentaje}</p>
            <p className="truncate text-[11px] font-semibold">{t.texto}</p>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between text-[11px] text-[#d1e0ff]" aria-hidden="true">
        <span>Compra</span>
        <span>Salida del bus →</span>
      </div>
    </div>
  )
}
