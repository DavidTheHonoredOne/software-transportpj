import { useMemo, useState } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Icono } from '@/components/Icono'
import { capacidadesAdmin } from '@/config'
import { iniciales } from '@/lib/formato'
import { emitirToast } from '@/lib/toasts'
import type { Conductor } from '@/types'
import { Buscador } from '../componentes/Buscador'
import { CeldaProximoViaje } from '../componentes/CeldaProximoViaje'
import { EncabezadoPagina } from '../componentes/EncabezadoPagina'
import { EsqueletoLista } from '../componentes/EsqueletoLista'
import { ESTADOS_CONDUCTOR } from '../componentes/estadosFlota'
import { FiltroEstados } from '../componentes/FiltroEstados'
import { FormularioConductor } from '../componentes/FormularioConductor'
import { InsigniaEstado } from '../componentes/InsigniaEstado'
import { MenuAcciones, type AccionMenu } from '../componentes/MenuAcciones'
import { ModalConfirmar } from '../componentes/ModalConfirmar'
import { ModalErrorEstado } from '../componentes/ModalErrorEstado'
import { PanelLateral } from '../componentes/PanelLateral'
import { TarjetasResumen, type DatoResumen } from '../componentes/TarjetasResumen'
import { errorEstadoConductor, type ContenidoErrorEstado } from '../errorEstado'
import { useCambiarEstadoConductor, useConductoresAdmin, useEliminarConductor } from '../hooks/useAdmin'

type Filtro = 'todos' | 'activos' | 'inactivos'

/** "3105550101" → "310 555 0101" */
const formatearTelefono = (t: string) => {
  const d = t.replace(/\D/g, '')
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : t
}

const viajesHoyTexto = (n: number) => (n === 0 ? 'Sin viajes hoy' : `${n} ${n === 1 ? 'viaje' : 'viajes'} hoy`)

/** Conductores: resumen, búsqueda, filtros, acciones por fila y registro/edición en panel lateral. */
export function AdminConductores() {
  const conductoresQuery = useConductoresAdmin()
  const cambiarEstado = useCambiarEstadoConductor()
  const eliminar = useEliminarConductor()

  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  // null: cerrado; 'nuevo': crear; Conductor: editar
  const [panel, setPanel] = useState<'nuevo' | Conductor | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [aEliminar, setAEliminar] = useState<Conductor | null>(null)
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null)
  // Por qué el servidor rechazó un cambio de estado (409 u otro error): se explica en un modal.
  const [errorEstado, setErrorEstado] = useState<ContenidoErrorEstado | null>(null)
  // Conductores con un cambio de estado en curso: su botón de acciones queda deshabilitado.
  const [procesando, setProcesando] = useState<ReadonlySet<string>>(() => new Set())

  const conductores = useMemo(() => conductoresQuery.data ?? [], [conductoresQuery.data])
  const cuenta = (f: (c: Conductor) => boolean) => conductores.filter(f).length

  // Lo que se muestra depende de los datos que envía el servidor: sin dato, no hay columna, filtro ni tarjeta.
  const inactivos = cuenta((c) => c.estado === 'inactivo')
  const hayDocumento = conductores.some((c) => Boolean(c.documento))
  const hayProximo = conductores.some((c) => c.proximoViaje !== undefined)
  // Sin conductores inactivos, "Activos" sería lo mismo que "Todos": no hay filtros.
  const filtroActivo: Filtro = inactivos > 0 ? filtro : 'todos'

  const texto = busqueda.trim().toLowerCase()
  const digitos = texto.replace(/\D/g, '')
  const visibles = conductores.filter((c) => {
    const coincide =
      !texto || `${c.nombres} ${c.apellidos}`.toLowerCase().includes(texto) || (Boolean(digitos) && (c.documento ?? '').includes(digitos))
    const enFiltro = filtroActivo === 'todos' || (filtroActivo === 'inactivos' ? c.estado === 'inactivo' : c.estado !== 'inactivo')
    return coincide && enFiltro
  })

  const tarjetas: DatoResumen[] = [
    { valor: conductores.length, texto: 'Conductores', color: 'oscuro' },
    { valor: cuenta((c) => c.estado === 'disponible'), texto: 'Disponibles', color: 'verde' },
    { valor: cuenta((c) => c.estado === 'con_viaje' || c.estado === 'en_viaje'), texto: 'Con viaje o en ruta', color: 'azul' },
  ]
  if (inactivos > 0) tarjetas.push({ valor: inactivos, texto: 'Inactivos', color: 'naranja' })

  const nombre = (c: Conductor) => `${c.nombres} ${c.apellidos}`

  // El estado en pantalla solo cambia cuando el servidor responde 200 (se recarga la lista);
  // con un error (p. ej. 409) se explica en un modal y el conductor queda como estaba.
  const ponerEstado = async (c: Conductor, estado: 'disponible' | 'inactivo') => {
    if (procesando.has(c.id)) return
    setProcesando((s) => new Set(s).add(c.id))
    try {
      await cambiarEstado.mutateAsync({ id: c.id, estado })
      emitirToast(estado === 'inactivo' ? 'Conductor desactivado.' : 'Conductor reactivado.')
    } catch (e) {
      setErrorEstado(errorEstadoConductor(leerErrorApi(e), nombre(c)))
    } finally {
      setProcesando((s) => {
        const otro = new Set(s)
        otro.delete(c.id)
        return otro
      })
    }
  }

  const confirmarEliminar = () => {
    if (!aEliminar || eliminar.isPending) return
    eliminar.mutate(aEliminar.id, {
      onSuccess: () => {
        emitirToast('Conductor eliminado.')
        setAEliminar(null)
      },
      onError: (e) => setErrorEliminar(leerErrorApi(e).mensaje),
    })
  }

  // Solo las acciones que el servidor permite (ver capacidadesAdmin en src/config.ts).
  const accionesDe = (c: Conductor): AccionMenu[] => {
    const acciones: AccionMenu[] = []
    if (capacidadesAdmin.editarConductor) acciones.push({ texto: 'Editar', icono: 'editar', onElegir: () => setPanel(c) })
    if (capacidadesAdmin.estadoConductor) {
      acciones.push(
        c.estado === 'inactivo'
          ? { texto: 'Reactivar', icono: 'check', onElegir: () => void ponerEstado(c, 'disponible') }
          : { texto: 'Desactivar', icono: 'x', onElegir: () => void ponerEstado(c, 'inactivo') },
      )
    }
    if (capacidadesAdmin.eliminarConductor) {
      acciones.push({
        texto: 'Eliminar',
        icono: 'basura',
        peligro: true,
        onElegir: () => {
          setErrorEliminar(null)
          eliminar.reset()
          setAEliminar(c)
        },
      })
    }
    return acciones
  }
  const mostrarAcciones = visibles.some((c) => accionesDe(c).length > 0)

  const editando = panel !== null && panel !== 'nuevo' ? panel : null

  return (
    <div className="mx-auto w-full max-w-[1140px]">
      <EncabezadoPagina
        arriba={
          <>
            Administración / <b className="text-oscuro">Conductores</b>
          </>
        }
        titulo="Conductores"
        accion={
          <Boton onClick={() => setPanel('nuevo')}>
            <Icono nombre="mas" tamano={18} />
            Nuevo conductor
          </Boton>
        }
      />

      <div className="mt-6">
        <TarjetasResumen datos={tarjetas} />
      </div>

      <section className="mt-5 rounded-tarjeta border border-borde bg-white" aria-busy={conductoresQuery.isPending}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borde p-4">
          <Buscador
            id="buscar-conductor"
            texto={hayDocumento ? 'Buscar por nombre o cédula' : 'Buscar por nombre'}
            valor={busqueda}
            onCambiar={setBusqueda}
          />
          {inactivos > 0 && (
            <FiltroEstados
              etiqueta="Filtrar conductores por estado"
              valor={filtroActivo}
              onCambiar={setFiltro}
              opciones={[
                { id: 'todos', texto: 'Todos' },
                { id: 'activos', texto: 'Activos' },
                { id: 'inactivos', texto: 'Inactivos' },
              ]}
            />
          )}
        </div>

        {conductoresQuery.isPending && (
          <div className="p-5">
            <EsqueletoLista filas={4} />
          </div>
        )}
        {conductoresQuery.isError && (
          <div className="p-5">
            <Aviso titulo="No pudimos cargar los conductores">{leerErrorApi(conductoresQuery.error).mensaje}</Aviso>
          </div>
        )}
        {conductoresQuery.isSuccess && visibles.length === 0 && (
          <p className="px-5 py-12 text-center text-sm text-gris">
            {conductores.length === 0 ? 'Aún no hay conductores registrados.' : 'Ningún conductor coincide con la búsqueda o el filtro.'}
          </p>
        )}
        {conductoresQuery.isSuccess && visibles.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left">
              <caption className="sr-only">Conductores</caption>
              <thead>
                <tr className="text-xs font-bold tracking-wide text-gris uppercase">
                  <th scope="col" className="px-5 py-3.5">Conductor</th>
                  <th scope="col" className="px-3 py-3.5">Licencia</th>
                  <th scope="col" className="px-3 py-3.5">{hayProximo ? 'Próximo viaje' : 'Viajes hoy'}</th>
                  <th scope="col" className="px-3 py-3.5">Estado</th>
                  {mostrarAcciones && <th scope="col" className="px-5 py-3.5 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="escalonado">
                {visibles.map((c) => {
                  const e = ESTADOS_CONDUCTOR[c.estado] ?? ESTADOS_CONDUCTOR.disponible
                  const contacto = [c.documento && `CC •••• ${c.documento.slice(-4)}`, c.telefono && formatearTelefono(c.telefono)]
                    .filter(Boolean)
                    .join(' · ')
                  return (
                    <tr key={c.id} className="border-t border-borde transition-colors duration-200 hover:bg-fondo/60">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-azul-claro text-sm font-bold text-azul" aria-hidden="true">
                            {iniciales(c.nombres, c.apellidos)}
                          </span>
                          <div>
                            <p className="font-bold text-oscuro">{nombre(c)}</p>
                            {contacto && <p className="text-xs text-gris">{contacto}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="font-bold text-oscuro">{c.licencia}</p>
                      </td>
                      <td className="px-3 py-3.5">
                        {hayProximo ? (
                          <CeldaProximoViaje proximo={c.proximoViaje} sinDato={viajesHoyTexto(c.viajesHoy)} />
                        ) : (
                          <span className="text-sm text-gris">{viajesHoyTexto(c.viajesHoy)}</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5">
                        <InsigniaEstado tono={e.tono} texto={e.texto} />
                      </td>
                      {mostrarAcciones && (
                        <td className="px-5 py-3.5 text-right">
                          <MenuAcciones
                            etiqueta={`Acciones de ${nombre(c)}`}
                            acciones={accionesDe(c)}
                            ocupado={procesando.has(c.id)}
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
        &quot;Disponible&quot;, &quot;Con viaje asignado&quot; y &quot;En viaje&quot; los calcula el sistema.
        {capacidadesAdmin.estadoConductor && <> &quot;Inactivo&quot; lo pone el administrador.</>}
      </p>

      <PanelLateral
        abierto={panel !== null}
        titulo={editando ? 'Editar conductor' : 'Nuevo conductor'}
        descripcion={editando ? nombre(editando) : 'Podrás asignarlo al programar viajes.'}
        bloqueado={guardando}
        onCerrar={() => setPanel(null)}
      >
        <FormularioConductor
          key={editando?.id ?? 'nuevo'}
          conductores={conductores}
          editando={editando}
          onOcupado={setGuardando}
          onCerrar={() => setPanel(null)}
        />
      </PanelLateral>

      <ModalErrorEstado contenido={errorEstado} onCerrar={() => setErrorEstado(null)} />

      <ModalConfirmar
        abierto={aEliminar !== null}
        titulo="¿Eliminar este conductor?"
        textoConfirmar="Sí, eliminar conductor"
        procesando={eliminar.isPending}
        error={errorEliminar}
        onConfirmar={confirmarEliminar}
        onCerrar={() => setAEliminar(null)}
      >
        {aEliminar && (
          <p>
            Vas a eliminar a <b className="text-oscuro">{nombre(aEliminar)}</b>. No se puede eliminar si tiene viajes
            programados. Esta acción no se puede deshacer.
          </p>
        )}
      </ModalConfirmar>
    </div>
  )
}
