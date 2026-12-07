import { useSearchParams } from 'react-router'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { useAhora } from '@/features/compra/hooks/useAhora'
import type { FiltroCompras } from '@/types'
import { PestanasCompras } from '../componentes/PestanasCompras'
import { SinCompras } from '../componentes/SinCompras'
import { TarjetaCompra } from '../componentes/TarjetaCompra'
import { TarjetaCompraCargando } from '../componentes/TarjetaCompraCargando'
import { esFiltro } from '../filtros'
import { useCompras } from '../hooks/useTiquetes'

export function MisTiquetes() {
  const [params, setParams] = useSearchParams()
  const valor = params.get('filtro')
  const filtro: FiltroCompras = esFiltro(valor) ? valor : 'proximos'
  const compras = useCompras(filtro)
  const ahora = useAhora()

  const cambiar = (nuevo: FiltroCompras) => setParams(nuevo === 'proximos' ? {} : { filtro: nuevo }, { replace: true })

  return (
    <div className="mx-auto w-full max-w-[1000px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-extrabold text-oscuro">Mis tiquetes</h1>
          <p className="mt-1 text-[15px] text-gris">Consulta tus viajes y cancela si cambian tus planes.</p>
        </div>
        <PestanasCompras activo={filtro} onCambiar={cambiar} />
      </div>

      <section className="escalonado mt-7 flex flex-col gap-4" aria-live="polite" aria-busy={compras.isPending}>
        {compras.isPending && [0, 1, 2].map((i) => <TarjetaCompraCargando key={i} />)}

        {compras.isError && (
          <Aviso titulo="No pudimos cargar tus compras">
            {leerErrorApi(compras.error).mensaje}{' '}
            <Boton variante="enlace" tamano="sm" onClick={() => void compras.refetch()}>
              Intentar de nuevo
            </Boton>
          </Aviso>
        )}

        {compras.isSuccess && compras.data.length === 0 && <SinCompras filtro={filtro} />}

        {compras.isSuccess &&
          compras.data.map((c, i) => (
            <TarjetaCompra key={c.id} compra={c} ahora={ahora} destacada={filtro === 'proximos' && i === 0} />
          ))}
      </section>
    </div>
  )
}
