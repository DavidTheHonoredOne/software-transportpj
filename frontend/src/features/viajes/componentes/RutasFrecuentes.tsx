import { useRutas } from '../hooks/useConsultas'
import { TarjetaRutaFrecuente } from './TarjetaRutaFrecuente'

export function RutasFrecuentes() {
  const rutas = useRutas()
  if (rutas.isError) return null

  return (
    <section aria-labelledby="titulo-frecuentes">
      <h2 id="titulo-frecuentes" className="text-[22px] font-bold text-oscuro">
        Rutas frecuentes
      </h2>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {rutas.isPending
          ? Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-[120px] animate-pulse motion-reduce:animate-none rounded-tarjeta border border-borde bg-white" />
            ))
          : rutas.data.slice(0, 4).map((r) => <TarjetaRutaFrecuente key={r.id} ruta={r} />)}
      </div>
    </section>
  )
}
