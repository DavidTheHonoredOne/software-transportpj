interface TituloSeccionProps {
  id: string
  antetitulo: string
  titulo: string
}

/** Antetítulo azul en mayúsculas + título de sección del inicio. */
export function TituloSeccion({ id, antetitulo, titulo }: TituloSeccionProps) {
  return (
    <>
      <p className="text-xs font-bold tracking-[0.12em] text-azul uppercase">{antetitulo}</p>
      <h2 id={id} className="mt-2 text-[28px] leading-tight font-extrabold tracking-tight text-oscuro">
        {titulo}
      </h2>
    </>
  )
}
