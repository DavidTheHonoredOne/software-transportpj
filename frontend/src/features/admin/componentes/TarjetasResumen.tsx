export interface DatoResumen {
  valor: number | string
  texto: string
  color: 'oscuro' | 'verde' | 'azul' | 'naranja'
}

const colores = {
  oscuro: 'bg-oscuro',
  verde: 'bg-[#17b26a]',
  azul: 'bg-azul',
  naranja: 'bg-[#f79009]',
}

/** Fila de 4 indicadores con una barra de color a la izquierda. */
export function TarjetasResumen({ datos }: { datos: DatoResumen[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {datos.map((d) => (
        <li key={d.texto} className="flex items-center gap-4 rounded-tarjeta border border-borde bg-white px-5 py-4">
          <span className={`h-10 w-2 shrink-0 rounded-full ${colores[d.color]}`} aria-hidden="true" />
          <div>
            <p className="text-2xl leading-tight font-extrabold text-oscuro">{d.valor}</p>
            <p className="text-sm text-gris">{d.texto}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
