import { useLayoutEffect, useRef } from 'react'
import type { PestanaMisTiquetes } from '@/types'
import { pestanasMisTiquetes } from '../filtros'

interface PestanasComprasProps {
  activo: PestanaMisTiquetes
  cantidadPendientes?: number
  onCambiar: (filtro: PestanaMisTiquetes) => void
}

/** Control segmentado Próximos / Pagos pendientes / Pasados / Cancelados. */
export function PestanasCompras({ activo, cantidadPendientes = 0, onCambiar }: PestanasComprasProps) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const pastillaRef = useRef<HTMLSpanElement>(null)

  // La pastilla blanca se coloca bajo la pestaña activa y se desliza (transform, 200 ms) al cambiar.
  // Se mide el botón porque las etiquetas tienen anchos distintos y el control puede pasar a dos líneas.
  useLayoutEffect(() => {
    const contenedor = contenedorRef.current
    const pastilla = pastillaRef.current
    if (!contenedor || !pastilla) return
    const colocar = () => {
      const boton = contenedor.querySelector<HTMLElement>('[aria-selected="true"]')
      if (!boton) return
      pastilla.style.width = `${boton.offsetWidth}px`
      pastilla.style.height = `${boton.offsetHeight}px`
      pastilla.style.transform = `translate(${boton.offsetLeft}px, ${boton.offsetTop}px)`
      pastilla.hidden = false
    }
    colocar()
    // Solo anima después de la primera colocación, para que no entre deslizándose desde la esquina.
    const marco = requestAnimationFrame(() => {
      pastilla.dataset.lista = ''
    })
    const observador = new ResizeObserver(colocar)
    observador.observe(contenedor)
    return () => {
      cancelAnimationFrame(marco)
      observador.disconnect()
    }
  }, [activo, cantidadPendientes])

  return (
    <div
      ref={contenedorRef}
      role="tablist"
      aria-label="Filtrar compras"
      className="relative inline-flex flex-wrap rounded-campo bg-[#f2f4f7] p-1"
    >
      <span
        ref={pastillaRef}
        hidden
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 rounded-[9px] bg-white shadow-sm data-lista:transition-[transform,width,height] data-lista:duration-200 data-lista:ease-out motion-reduce:transition-none"
      />
      {pestanasMisTiquetes.map((f) => {
        const seleccionado = f.valor === activo
        const mostrarBadge = f.valor === 'pendientes' && cantidadPendientes > 0
        return (
          <button
            key={f.valor}
            type="button"
            role="tab"
            aria-selected={seleccionado}
            onClick={() => onCambiar(f.valor)}
            className={`relative inline-flex items-center gap-1.5 rounded-[9px] px-4 py-2 text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none ${
              seleccionado ? 'text-oscuro' : 'text-gris hover:text-oscuro'
            }`}
          >
            <span>{f.etiqueta}</span>
            {mostrarBadge && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-naranja px-1.5 py-0.5 text-xs leading-none font-bold text-oscuro">
                {cantidadPendientes}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
