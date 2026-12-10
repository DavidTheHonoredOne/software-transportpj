import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { clasesBoton } from '@/components/estilosBoton'
import { Entrada } from '@/components/Entrada'
import { Icono } from '@/components/Icono'
import { capacidadesAdmin } from '@/config'
import { formatearFechaLarga, formatearHora, hoyIso } from '@/lib/fechas'
import { emitirToast } from '@/lib/toasts'
import type { EstadoViaje, ViajeAdmin } from '@/types'
import { EncabezadoPagina } from '../componentes/EncabezadoPagina'
import { EsqueletoLista } from '../componentes/EsqueletoLista'
import { ESTADOS_VIAJE } from '../componentes/estadosViaje'
import { FilaViaje } from '../componentes/FilaViaje'
import { FiltroEstados, type OpcionFiltro } from '../componentes/FiltroEstados'
import { ModalConfirmar } from '../componentes/ModalConfirmar'
import { useCancelarViaje, useViajesAdmin } from '../hooks/useAdmin'
import { estadoDeViaje } from '../utilidades'

type Filtro = 'todos' | EstadoViaje
const ORDEN: EstadoViaje[] = ['programado', 'en_curso', 'finalizado', 'cancelado']

/** Lista de viajes de un día con su estado, ocupación y la opción de cancelar los programados. */
export function AdminViajes() {
  const [params, setParams] = useSearchParams()
  const fecha = params.get('fecha') || hoyIso()
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [aCancelar, setACancelar] = useState<ViajeAdmin | null>(null)
  const [errorCancelar, setErrorCancelar] = useState<string | null>(null)

  const viajesQuery = useViajesAdmin(fecha)
  const cancelar = useCancelarViaje()

  const conEstado = useMemo(
    () => (viajesQuery.data ?? []).map((v) => ({ viaje: v, estado: estadoDeViaje(v) })),
    [viajesQuery.data],
  )
  const cantidad = (e: EstadoViaje) => conEstado.filter((x) => x.estado === e).length
  // "Cancelado" es un estado manual: su filtro solo aparece si hay algún viaje cancelado.
  const opciones: OpcionFiltro<Filtro>[] = [
    { id: 'todos', texto: 'Todos', cantidad: conEstado.length },
    ...ORDEN.filter((e) => e !== 'cancelado' || cantidad(e) > 0).map((e) => ({
      id: e,
      texto: ESTADOS_VIAJE[e].plural,
      cantidad: cantidad(e),
    })),
  ]
  const filtroActivo: Filtro = opciones.some((o) => o.id === filtro) ? filtro : 'todos'
  const visibles = filtroActivo === 'todos' ? conEstado : conEstado.filter((x) => x.estado === filtroActivo)
  // Columnas sin datos del servidor se ocultan en vez de llenarse de "—".
  const mostrarVendidas = conEstado.some(({ viaje }) => viaje.sillasVendidas !== undefined && Boolean(viaje.capacidad))
  // "Cancelar viaje" solo si el servidor lo permite y hay algún viaje programado a la vista.
  const mostrarAcciones = capacidadesAdmin.cancelarViaje && visibles.some((x) => x.estado === 'programado')

  const cerrarModal = () => {
    setACancelar(null)
    setErrorCancelar(null)
    cancelar.reset()
  }

  const confirmarCancelacion = () => {
    if (!aCancelar || cancelar.isPending) return
    cancelar.mutate(aCancelar.id, {
      onSuccess: () => {
        emitirToast('Viaje cancelado.')
        cerrarModal()
      },
      onError: (e) => {
        setErrorCancelar(leerErrorApi(e).mensaje)
      },
    })
  }

  return (
    <div className="mx-auto w-full max-w-[1140px]">
      <EncabezadoPagina
        titulo="Viajes"
        descripcion="Todos los viajes programados y en qué estado está cada uno."
        accion={
          <Link to="/admin/viajes/programar" className={clasesBoton('primario', 'md')}>
            <Icono nombre="mas" tamano={18} />
            Nuevo viaje
          </Link>
        }
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <FiltroEstados etiqueta="Filtrar por estado" opciones={opciones} valor={filtroActivo} onCambiar={setFiltro} />
        <div className="flex items-center gap-3">
          <label htmlFor="filtro-fecha" className="text-sm font-semibold text-etiqueta">
            Fecha
          </label>
          <Entrada
            id="filtro-fecha"
            type="date"
            value={fecha}
            onChange={(e) => {
              if (e.target.value) setParams({ fecha: e.target.value }, { replace: true })
            }}
            className="h-10 w-[170px] font-semibold"
          />
        </div>
      </div>

      <section className="mt-5 overflow-hidden rounded-tarjeta border border-borde bg-white" aria-busy={viajesQuery.isPending}>
        {viajesQuery.isPending && (
          <div className="p-5">
            <EsqueletoLista filas={4} />
          </div>
        )}

        {viajesQuery.isError && (
          <div className="p-5">
            <Aviso titulo="No pudimos cargar los viajes">
              {leerErrorApi(viajesQuery.error).mensaje}{' '}
              <Boton variante="enlace" tamano="sm" onClick={() => void viajesQuery.refetch()}>
                Intentar de nuevo
              </Boton>
            </Aviso>
          </div>
        )}

        {viajesQuery.isSuccess && visibles.length === 0 && (
          <p className="px-5 py-12 text-center text-sm text-gris">
            {conEstado.length === 0
              ? `No hay viajes para el ${formatearFechaLarga(fecha)}.`
              : 'Ningún viaje coincide con este filtro.'}
          </p>
        )}

        {viajesQuery.isSuccess && visibles.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left">
              <caption className="sr-only">Viajes del {formatearFechaLarga(fecha)}</caption>
              <thead>
                <tr className="text-xs font-bold tracking-wide text-gris uppercase">
                  <th scope="col" className="px-5 py-3.5">Horario</th>
                  <th scope="col" className="px-3 py-3.5">Ruta</th>
                  <th scope="col" className="px-3 py-3.5">Bus</th>
                  <th scope="col" className="px-3 py-3.5">Conductor</th>
                  {mostrarVendidas && <th scope="col" className="px-3 py-3.5">Vendidas</th>}
                  <th scope="col" className="px-3 py-3.5">Estado</th>
                  {mostrarAcciones && (
                    <th scope="col" className="px-5 py-3.5"><span className="sr-only">Acciones</span></th>
                  )}
                </tr>
              </thead>
              <tbody className="escalonado">
                {visibles.map(({ viaje, estado }) => (
                  <FilaViaje
                    key={viaje.id}
                    viaje={viaje}
                    estado={estado}
                    mostrarVendidas={mostrarVendidas}
                    mostrarAcciones={mostrarAcciones}
                    onCancelar={setACancelar}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-gris">
        <span><b className="text-azul">Programado:</b> aún no sale, se pueden vender sillas.</span>
        <span><b className="text-[#c4320a]">En curso:</b> el bus ya salió.</span>
        <span><b className="text-oscuro">Finalizado:</b> ya llegó a su destino.</span>
        <span><b className="text-rojo">Cancelado:</b> lo canceló la empresa.</span>
      </p>

      <ModalConfirmar
        abierto={aCancelar !== null}
        titulo="¿Cancelar este viaje?"
        textoConfirmar="Sí, cancelar viaje"
        procesando={cancelar.isPending}
        error={errorCancelar}
        onConfirmar={confirmarCancelacion}
        onCerrar={cerrarModal}
      >
        {aCancelar && (
          <>
            <p>
              <b className="text-oscuro">
                {aCancelar.origen} → {aCancelar.destino}
              </b>{' '}
              · {formatearHora(aCancelar.salida)} · Bus N.º {aCancelar.busNumero}
            </p>
            <p className="mt-2">
              El viaje dejará de venderse
              {aCancelar.sillasVendidas
                ? `. Las compras de sus ${aCancelar.sillasVendidas} sillas vendidas quedarán canceladas con reembolso.`
                : '.'}{' '}
              Esta acción no se puede deshacer.
            </p>
          </>
        )}
      </ModalConfirmar>
    </div>
  )
}
