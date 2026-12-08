import { useMemo, useState } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Icono } from '@/components/Icono'
import { iniciales } from '@/lib/formato'
import { emitirToast } from '@/lib/toasts'
import type { Conductor } from '@/types'
import { AvisoAccionesPendientes } from '../componentes/AvisoAccionesPendientes'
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
import { PanelLateral } from '../componentes/PanelLateral'
import { TarjetasResumen } from '../componentes/TarjetasResumen'
import { useCambiarEstadoConductor, useConductoresAdmin, useEliminarConductor } from '../hooks/useAdmin'
import { marcarSiNoExiste, useAccionesNoDisponibles } from '../hooks/useDisponiblePronto'
import { diasHasta } from '../utilidades'

type Filtro = 'todos' | 'activos' | 'inactivos'
const DIAS_AVISO_LICENCIA = 30

/** "Al día", "Vence en 21 días" o "Vencida" según `licenciaVence` (Admin v2). */
function estadoLicencia(c: Conductor): { texto: string; clase: string; alerta: boolean } | null {
  if (!c.licenciaVence) return null
  const dias = diasHasta(c.licenciaVence)
  if (dias < 0) return { texto: 'Vencida', clase: 'text-rojo', alerta: true }
  if (dias <= DIAS_AVISO_LICENCIA) {
    return { texto: dias === 0 ? 'Vence hoy' : `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`, clase: 'text-[#c4320a]', alerta: true }
  }
  return { texto: 'Al día', clase: 'text-verde', alerta: false }
}

const viajesHoyTexto = (n: number) => (n === 0 ? 'Sin viajes hoy' : `${n} ${n === 1 ? 'viaje' : 'viajes'} hoy`)

/** Conductores: resumen, búsqueda, filtros, acciones por fila y registro/edición en panel lateral. */
export function AdminConductores() {
  const conductoresQuery = useConductoresAdmin()
  const cambiarEstado = useCambiarEstadoConductor()
  const eliminar = useEliminarConductor()
  const noDisponibles = useAccionesNoDisponibles()

  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  // null: cerrado; 'nuevo': crear; Conductor: editar
  const [panel, setPanel] = useState<'nuevo' | Conductor | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [aEliminar, setAEliminar] = useState<Conductor | null>(null)
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  const conductores = useMemo(() => conductoresQuery.data ?? [], [conductoresQuery.data])
  const cuenta = (f: (c: Conductor) => boolean) => conductores.filter(f).length

  const texto = busqueda.trim().toLowerCase()
  const visibles = conductores.filter((c) => {
    const coincide =
      !texto || `${c.nombres} ${c.apellidos}`.toLowerCase().includes(texto) || (c.cedula ?? '').includes(texto.replace(/\D/g, '') || '§')
    const enFiltro = filtro === 'todos' || (filtro === 'inactivos' ? c.estado === 'inactivo' : c.estado !== 'inactivo')
    return coincide && enFiltro
  })

  const nombre = (c: Conductor) => `${c.nombres} ${c.apellidos}`

  const ponerEstado = (c: Conductor, estado: 'disponible' | 'inactivo') => {
    setErrorAccion(null)
    cambiarEstado.mutate(
      { id: c.id, estado },
      {
        onSuccess: () => emitirToast(estado === 'inactivo' ? 'Conductor desactivado.' : 'Conductor reactivado.'),
        onError: (e) => {
          if (!marcarSiNoExiste('estadoConductor', e)) setErrorAccion(`${nombre(c)}: ${leerErrorApi(e).mensaje}`)
        },
      },
    )
  }

  const confirmarEliminar = () => {
    if (!aEliminar || eliminar.isPending) return
    eliminar.mutate(aEliminar.id, {
      onSuccess: () => {
        emitirToast('Conductor eliminado.')
        setAEliminar(null)
      },
      onError: (e) => {
        if (marcarSiNoExiste('eliminarConductor', e)) {
          setAEliminar(null)
          return
        }
        setErrorEliminar(leerErrorApi(e).mensaje)
      },
    })
  }

  // Las acciones que el servidor aún no tiene no se muestran (hay un solo aviso arriba de la tabla).
  const accionesDe = (c: Conductor): AccionMenu[] => {
    const acciones: AccionMenu[] = []
    if (!noDisponibles.has('editarConductor')) acciones.push({ texto: 'Editar', icono: 'editar', onElegir: () => setPanel(c) })
    if (!noDisponibles.has('estadoConductor')) {
      acciones.push(
        c.estado === 'inactivo'
          ? { texto: 'Reactivar', icono: 'check', onElegir: () => ponerEstado(c, 'disponible') }
          : { texto: 'Desactivar', icono: 'x', onElegir: () => ponerEstado(c, 'inactivo') },
      )
    }
    if (!noDisponibles.has('eliminarConductor')) {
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
  const mostrarAcciones = !(['editarConductor', 'estadoConductor', 'eliminarConductor'] as const).every((a) => noDisponibles.has(a))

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
        <TarjetasResumen
          datos={[
            { valor: conductores.length, texto: 'Conductores', color: 'oscuro' },
            { valor: cuenta((c) => c.estado === 'disponible'), texto: 'Disponibles', color: 'verde' },
            { valor: cuenta((c) => c.estado === 'con_viaje' || c.estado === 'en_viaje'), texto: 'Con viaje o en ruta', color: 'azul' },
            { valor: cuenta((c) => Boolean(estadoLicencia(c)?.alerta)), texto: 'Licencia por vencer o vencida', color: 'naranja' },
          ]}
        />
      </div>

      <AvisoAccionesPendientes acciones={['editarConductor', 'estadoConductor', 'eliminarConductor']} />

      {errorAccion && (
        <Aviso className="mt-5" titulo="No se pudo cambiar el estado">
          {errorAccion}
        </Aviso>
      )}

      <section className="mt-5 rounded-tarjeta border border-borde bg-white" aria-busy={conductoresQuery.isPending}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borde p-4">
          <Buscador id="buscar-conductor" texto="Buscar por nombre o cédula" valor={busqueda} onCambiar={setBusqueda} />
          <FiltroEstados
            etiqueta="Filtrar conductores por estado"
            valor={filtro}
            onCambiar={setFiltro}
            opciones={[
              { id: 'todos', texto: 'Todos' },
              { id: 'activos', texto: 'Activos' },
              { id: 'inactivos', texto: 'Inactivos' },
            ]}
          />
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
                  <th scope="col" className="px-3 py-3.5">Próximo viaje</th>
                  <th scope="col" className="px-3 py-3.5">Estado</th>
                  {mostrarAcciones && <th scope="col" className="px-5 py-3.5 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="escalonado">
                {visibles.map((c) => {
                  const e = ESTADOS_CONDUCTOR[c.estado] ?? ESTADOS_CONDUCTOR.disponible
                  const licencia = estadoLicencia(c)
                  const contacto = [c.cedula && `CC •••• ${c.cedula.slice(-4)}`, c.celular].filter(Boolean).join(' · ')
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
                        {licencia && <p className={`text-xs font-semibold ${licencia.clase}`}>{licencia.texto}</p>}
                      </td>
                      <td className="px-3 py-3.5">
                        <CeldaProximoViaje proximo={c.proximoViaje} sinDato={viajesHoyTexto(c.viajesHoy)} />
                      </td>
                      <td className="px-3 py-3.5">
                        <InsigniaEstado tono={e.tono} texto={e.texto} />
                      </td>
                      {mostrarAcciones && (
                        <td className="px-5 py-3.5 text-right">
                          <MenuAcciones etiqueta={`Acciones de ${nombre(c)}`} acciones={accionesDe(c)} />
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
        &quot;Inactivo&quot; lo pone el administrador o se aplica solo si la licencia vence.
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
