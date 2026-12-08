import type { EtiquetaBloque } from '../etiquetasAgenda'

interface BloqueAgendaProps {
  /** Posición y ancho en % de la línea de tiempo */
  izquierda: number
  ancho: number
  etiqueta: EtiquetaBloque
  /** Detalle completo: va en el tooltip y en el nombre accesible */
  descripcion: string
  clases: string
  tooltipId: string
  tooltipVisible: boolean
  onMostrar: (el: HTMLElement) => void
  onOcultar: () => void
}

/** Un viaje en la agenda del día. Nunca corta texto: muestra lo que cabe y el resto va en el tooltip. */
export function BloqueAgenda({
  izquierda,
  ancho,
  etiqueta,
  descripcion,
  clases,
  tooltipId,
  tooltipVisible,
  onMostrar,
  onOcultar,
}: BloqueAgendaProps) {
  return (
    <div
      role="listitem"
      tabIndex={0}
      aria-label={descripcion}
      aria-describedby={tooltipVisible ? tooltipId : undefined}
      className={`absolute top-2 bottom-2 flex flex-col justify-center overflow-hidden rounded-lg border px-2 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-azul focus-visible:ring-offset-1 ${clases}`}
      style={{ left: `${izquierda}%`, width: `${ancho}%` }}
      onMouseEnter={(e) => onMostrar(e.currentTarget)}
      onMouseLeave={onOcultar}
      onFocus={(e) => onMostrar(e.currentTarget)}
      onBlur={onOcultar}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onOcultar()
      }}
    >
      {etiqueta.titulo && <span className="text-xs leading-tight font-bold">{etiqueta.titulo}</span>}
      {etiqueta.detalle && <span className="text-[11px] leading-tight font-medium opacity-85">{etiqueta.detalle}</span>}
    </div>
  )
}
