import { Spinner } from './Spinner'

export function CargandoPagina({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-azul">
      <Spinner tamano={32} />
      <p className="text-sm text-gris">{texto}</p>
    </div>
  )
}
