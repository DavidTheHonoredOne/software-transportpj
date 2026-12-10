import { useSearchParams } from 'react-router'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { useAhora } from '@/features/compra/hooks/useAhora'
import type { FiltroCompras, PestanaMisTiquetes } from '@/types'
import { PestanasCompras } from '../componentes/PestanasCompras'
import { SinCompras } from '../componentes/SinCompras'
import { TarjetaCompra } from '../componentes/TarjetaCompra'
import { TarjetaCompraCargando } from '../componentes/TarjetaCompraCargando'
import { TarjetaPagoPendiente } from '../componentes/TarjetaPagoPendiente'
import { esFiltro, esPestanaMisTiquetes } from '../filtros'
import { useCompras, usePagosPendientes } from '../hooks/useTiquetes'

export function MisTiquetes() {
  const [params, setParams] = useSearchParams()
  const valor = params.get('filtro')
  const pestana: PestanaMisTiquetes = esPestanaMisTiquetes(valor) ? valor : 'proximos'
  const esVistaPendientes = pestana === 'pendientes'
  const filtroCompras: FiltroCompras = esFiltro(valor) ? valor : 'proximos'

  const compras = useCompras(filtroCompras, !esVistaPendientes)
  const pendientes = usePagosPendientes()
  const ahora = useAhora()

  const cambiar = (nuevo: PestanaMisTiquetes) =>
    setParams(nuevo === 'proximos' ? {} : { filtro: nuevo }, { replace: true })

  const cargando = esVistaPendientes ? pendientes.isPending : compras.isPending

  return (
    <div className="mx-auto w-full max-w-[1000px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-extrabold text-oscuro">Mis tiquetes</h1>
          <p className="mt-1 text-[15px] text-gris">Consulta tus viajes y cancela si cambian tus planes.</p>
        </div>
        <PestanasCompras
          activo={pestana}
          cantidadPendientes={pendientes.data?.length ?? 0}
          onCambiar={cambiar}
        />
      </div>

      <section className="escalonado mt-7 flex flex-col gap-4" aria-live="polite" aria-busy={cargando}>
        {cargando && [0, 1, 2].map((i) => <TarjetaCompraCargando key={i} />)}

        {!esVistaPendientes && compras.isError && (
          <Aviso titulo="No pudimos cargar tus compras">
            {leerErrorApi(compras.error).mensaje}{' '}
            <Boton variante="enlace" tamano="sm" onClick={() => void compras.refetch()}>
              Intentar de nuevo
            </Boton>
          </Aviso>
        )}

        {esVistaPendientes && pendientes.isError && (
          <Aviso titulo="No pudimos cargar tus pagos pendientes">
            {leerErrorApi(pendientes.error).mensaje}{' '}
            <Boton variante="enlace" tamano="sm" onClick={() => void pendientes.refetch()}>
              Intentar de nuevo
            </Boton>
          </Aviso>
        )}

        {!esVistaPendientes && compras.isSuccess && compras.data.length === 0 && (
          <SinCompras filtro={pestana} />
        )}

        {esVistaPendientes && pendientes.isSuccess && pendientes.data.length === 0 && (
          <SinCompras filtro="pendientes" />
        )}

        {!esVistaPendientes &&
          compras.isSuccess &&
          compras.data.map((c, i) => (
            <TarjetaCompra key={c.id} compra={c} ahora={ahora} destacada={pestana === 'proximos' && i === 0} />
          ))}

        {esVistaPendientes &&
          pendientes.isSuccess &&
          pendientes.data.map((p) => (
            <TarjetaPagoPendiente
              key={p.idPago}
              pago={p}
              ahora={ahora}
              onPagoAprobado={() => cambiar('proximos')}
            />
          ))}
      </section>
    </div>
  )
}
