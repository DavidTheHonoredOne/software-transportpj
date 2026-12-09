import { useMemo, useState } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Icono } from '@/components/Icono'
import { capacidadesAdmin } from '@/config'
import { emitirToast } from '@/lib/toasts'
import type { Bus, EstadoBusManual } from '@/types'
import { Buscador } from '../componentes/Buscador'
import { CeldaProximoViaje } from '../componentes/CeldaProximoViaje'
import { EncabezadoPagina } from '../componentes/EncabezadoPagina'
import { EsqueletoLista } from '../componentes/EsqueletoLista'
import { ESTADOS_BUS } from '../componentes/estadosFlota'
import { FiltroEstados, type OpcionFiltro } from '../componentes/FiltroEstados'
import { FormularioBus } from '../componentes/FormularioBus'
import { InsigniaEstado } from '../componentes/InsigniaEstado'
import { MenuAcciones, type AccionMenu } from '../componentes/MenuAcciones'
import { ModalErrorEstado } from '../componentes/ModalErrorEstado'
import { ModalConfirmar } from '../componentes/ModalConfirmar'
import { PanelLateral } from '../componentes/PanelLateral'
import { PlacaBus } from '../componentes/PlacaBus'
import { TarjetasResumen, type DatoResumen } from '../componentes/TarjetasResumen'
import { errorEstadoBus, type ContenidoErrorEstado } from '../errorEstado'
import { useBusesAdmin, useCambiarEstadoBus, useEliminarBus } from '../hooks/useAdmin'

type Filtro = 'todos' | 'operando' | 'mantenimiento' | 'inactivo'
const OPERANDO = new Set(['disponible', 'con_viaje', 'en_viaje'])

const TEXTO_ESTADO: Record<EstadoBusManual, string> = {
  disponible: 'quedó disponible',
  mantenimiento: 'pasó a mantenimiento',
  inactivo: 'quedó inactivo',
}

/** Flota de buses: resumen, búsqueda, filtros, acciones por fila y registro en panel lateral. */
export function AdminBuses() {
  const busesQuery = useBusesAdmin()
  const cambiarEstado = useCambiarEstadoBus()
  const eliminar = useEliminarBus()

  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [panelAbierto, setPanelAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [aEliminar, setAEliminar] = useState<Bus | null>(null)
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null)
  // Por qué el servidor rechazó un cambio de estado (409 u otro error): se explica en un modal.
  const [errorEstado, setErrorEstado] = useState<ContenidoErrorEstado | null>(null)
  // Buses con un cambio de estado en curso: su botón de acciones queda deshabilitado.
  const [procesando, setProcesando] = useState<ReadonlySet<string>>(() => new Set())

  const buses = useMemo(() => busesQuery.data ?? [], [busesQuery.data])
  const cuenta = (f: (b: Bus) => boolean) => buses.filter(f).length

  // Filtros y tarjetas de estados manuales solo si hay algún bus en ese estado.
  const enMantenimiento = cuenta((b) => b.estado === 'mantenimiento')
  const inactivos = cuenta((b) => b.estado === 'inactivo')
  const opcionesFiltro: OpcionFiltro<Filtro>[] = [
    { id: 'todos', texto: 'Todos' },
    { id: 'operando', texto: 'Operando' },
    ...(enMantenimiento > 0 ? [{ id: 'mantenimiento' as const, texto: 'Mantenimiento' }] : []),
    ...(inactivos > 0 ? [{ id: 'inactivo' as const, texto: 'Inactivos' }] : []),
  ]
  // Sin estados manuales, "Operando" sería lo mismo que "Todos": no hay filtros.
  const hayFiltros = opcionesFiltro.length > 2
  const filtroActivo: Filtro = hayFiltros && opcionesFiltro.some((o) => o.id === filtro) ? filtro : 'todos'

  const texto = busqueda.trim().toLowerCase().replace(/[\s-]/g, '')
  const visibles = buses.filter((b) => {
    const coincide = !texto || b.numero.toLowerCase().includes(texto) || b.placa.toLowerCase().replace('-', '').includes(texto)
    const enFiltro =
      filtroActivo === 'todos' || (filtroActivo === 'operando' ? OPERANDO.has(b.estado) : b.estado === filtroActivo)
    return coincide && enFiltro
  })

  const tarjetas: DatoResumen[] = [
    { valor: buses.length, texto: 'Buses registrados', color: 'oscuro' },
    { valor: cuenta((b) => b.estado === 'disponible'), texto: 'Disponibles', color: 'verde' },
    { valor: cuenta((b) => b.estado === 'con_viaje' || b.estado === 'en_viaje'), texto: 'Con viaje o en ruta', color: 'azul' },
  ]
  if (enMantenimiento + inactivos > 0) {
    tarjetas.push({ valor: enMantenimiento + inactivos, texto: 'Mantenimiento o inactivos', color: 'naranja' })
  }

  const mostrarProximo = buses.some((b) => b.proximoViaje !== undefined)

  // El estado en pantalla solo cambia cuando el servidor responde 200 (se recarga la lista);
  // con un error (p. ej. 409) se explica en un modal y el bus queda como estaba.
  const ponerEstado = async (bus: Bus, estado: EstadoBusManual) => {
    if (procesando.has(bus.id)) return
    setProcesando((s) => new Set(s).add(bus.id))
    try {
      await cambiarEstado.mutateAsync({ id: bus.id, estado })
      emitirToast(`El bus ${TEXTO_ESTADO[estado]}.`)
    } catch (e) {
      setErrorEstado(errorEstadoBus(leerErrorApi(e), bus.numero, estado))
    } finally {
      setProcesando((s) => {
        const otro = new Set(s)
        otro.delete(bus.id)
        return otro
      })
    }
  }

  const confirmarEliminar = () => {
    if (!aEliminar || eliminar.isPending) return
    eliminar.mutate(aEliminar.id, {
      onSuccess: () => {
        emitirToast('Bus eliminado.')
        setAEliminar(null)
      },
      onError: (e) => setErrorEliminar(leerErrorApi(e).mensaje),
    })
  }

  // Solo las acciones que el servidor permite (ver capacidadesAdmin en src/config.ts).
  const accionesDe = (bus: Bus): AccionMenu[] => {
    const acciones: AccionMenu[] = []
    if (capacidadesAdmin.estadoBus) {
      if (bus.estado === 'mantenimiento') {
        acciones.push({ texto: 'Marcar disponible', icono: 'check', onElegir: () => void ponerEstado(bus, 'disponible') })
      } else if (bus.estado !== 'inactivo') {
        acciones.push({ texto: 'Enviar a mantenimiento', icono: 'herramienta', onElegir: () => void ponerEstado(bus, 'mantenimiento') })
      }
      acciones.push(
        bus.estado === 'inactivo'
          ? { texto: 'Reactivar', icono: 'check', onElegir: () => void ponerEstado(bus, 'disponible') }
          : { texto: 'Desactivar', icono: 'x', onElegir: () => void ponerEstado(bus, 'inactivo') },
      )
    }
    if (!capacidadesAdmin.eliminarBus) return acciones
    acciones.push({
      texto: 'Eliminar',
      icono: 'basura',
      peligro: true,
      onElegir: () => {
        setErrorEliminar(null)
        eliminar.reset()
        setAEliminar(bus)
      },
    })
    return acciones
  }
  const mostrarAcciones = visibles.some((b) => accionesDe(b).length > 0)

  return (
    <div className="mx-auto w-full max-w-[1140px]">
      <EncabezadoPagina
        arriba={
          <>
            Administración / <b className="text-oscuro">Buses</b>
          </>
        }
        titulo="Buses"
        accion={
          <Boton onClick={() => setPanelAbierto(true)}>
            <Icono nombre="mas" tamano={18} />
            Nuevo bus
          </Boton>
        }
      />

      <div className="mt-6">
        <TarjetasResumen datos={tarjetas} />
      </div>

      <section className="mt-5 rounded-tarjeta border border-borde bg-white" aria-busy={busesQuery.isPending}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borde p-4">
          <Buscador id="buscar-bus" texto="Buscar por número o placa" valor={busqueda} onCambiar={setBusqueda} />
          {hayFiltros && (
            <FiltroEstados
              etiqueta="Filtrar buses por estado"
              valor={filtroActivo}
              onCambiar={setFiltro}
              opciones={opcionesFiltro}
            />
          )}
        </div>

        {busesQuery.isPending && (
          <div className="p-5">
            <EsqueletoLista filas={4} />
          </div>
        )}
        {busesQuery.isError && (
          <div className="p-5">
            <Aviso titulo="No pudimos cargar los buses">{leerErrorApi(busesQuery.error).mensaje}</Aviso>
          </div>
        )}
        {busesQuery.isSuccess && visibles.length === 0 && (
          <p className="px-5 py-12 text-center text-sm text-gris">
            {buses.length === 0 ? 'Aún no hay buses registrados.' : 'Ningún bus coincide con la búsqueda o el filtro.'}
          </p>
        )}
        {busesQuery.isSuccess && visibles.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left">
              <caption className="sr-only">Buses</caption>
              <thead>
                <tr className="text-xs font-bold tracking-wide text-gris uppercase">
                  <th scope="col" className="px-5 py-3.5">Bus</th>
                  <th scope="col" className="px-3 py-3.5">Sillas</th>
                  {mostrarProximo && <th scope="col" className="px-3 py-3.5">Próximo viaje</th>}
                  <th scope="col" className="px-3 py-3.5">Estado</th>
                  {mostrarAcciones && <th scope="col" className="px-5 py-3.5 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="escalonado">
                {visibles.map((b) => {
                  const e = ESTADOS_BUS[b.estado] ?? ESTADOS_BUS.disponible
                  return (
                    <tr key={b.id} className="border-t border-borde transition-colors duration-200 hover:bg-fondo/60">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-campo bg-azul-claro text-azul" aria-hidden="true">
                            <Icono nombre="bus" tamano={20} />
                          </span>
                          <div>
                            <p className="font-bold text-oscuro">N.º {b.numero}</p>
                            <PlacaBus placa={b.placa} />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-sm text-gris">
                        {b.capacidad} · {b.distribucion.replace('+', ' + ')}
                      </td>
                      {mostrarProximo && (
                        <td className="px-3 py-3.5">
                          <CeldaProximoViaje proximo={b.proximoViaje} />
                        </td>
                      )}
                      <td className="px-3 py-3.5">
                        <InsigniaEstado tono={e.tono} texto={e.texto} />
                      </td>
                      {mostrarAcciones && (
                        <td className="px-5 py-3.5 text-right">
                          <MenuAcciones
                            etiqueta={`Acciones del bus N.º ${b.numero}`}
                            acciones={accionesDe(b)}
                            ocupado={procesando.has(b.id)}
                          />
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="mt-4 text-xs text-gris">
        &quot;Disponible&quot;, &quot;Con viaje asignado&quot; y &quot;En viaje&quot; los calcula el sistema según los
        viajes programados.
        {capacidadesAdmin.estadoBus && <> &quot;Mantenimiento&quot; e &quot;Inactivo&quot; los pone el administrador.</>}
      </p>

      <PanelLateral
        abierto={panelAbierto}
        titulo="Nuevo bus"
        descripcion="Aparecerá al programar viajes."
        bloqueado={guardando}
        onCerrar={() => setPanelAbierto(false)}
      >
        <FormularioBus buses={buses} onOcupado={setGuardando} onCerrar={() => setPanelAbierto(false)} />
      </PanelLateral>

      <ModalErrorEstado contenido={errorEstado} onCerrar={() => setErrorEstado(null)} />

      <ModalConfirmar
        abierto={aEliminar !== null}
        titulo="¿Eliminar este bus?"
        textoConfirmar="Sí, eliminar bus"
        procesando={eliminar.isPending}
        error={errorEliminar}
        onConfirmar={confirmarEliminar}
        onCerrar={() => setAEliminar(null)}
      >
        {aEliminar && (
          <p>
            Vas a eliminar el bus <b className="text-oscuro">N.º {aEliminar.numero}</b> ({aEliminar.placa}). No se puede
            eliminar si tiene viajes programados. Esta acción no se puede deshacer.
          </p>
        )}
      </ModalConfirmar>
    </div>
  )
}
