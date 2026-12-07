import { useMemo, useState, type FormEvent } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { Insignia } from '@/components/Insignia'
import { Selector } from '@/components/Selector'
import { Spinner } from '@/components/Spinner'
import { EsqueletoLista } from '../componentes/EsqueletoLista'
import { Tarjeta } from '@/components/Tarjeta'
import { formatearDuracion, formatearFechaLarga, formatearHora, hoyIso } from '@/lib/fechas'
import type { DetallesCruce, ViajeAdmin } from '@/types'
import {
  esDetallesCruce,
  intervaloViajeMinutos,
  seSolapan,
  useBusesAdmin,
  useConductoresAdmin,
  useProgramarViaje,
  useRutasAdmin,
  useViajesAdmin,
} from '../hooks/useAdmin'

const HORA_INICIO_AGENDA = 4 * 60
const HORA_FIN_AGENDA = 22 * 60
const RANGO_AGENDA = HORA_FIN_AGENDA - HORA_INICIO_AGENDA
const MARCAS_HORA = [4, 8, 12, 16, 20]

interface ConflictoCruceState {
  codigo: 'CRUCE_BUS' | 'CRUCE_CONDUCTOR'
  mensaje: string
  detalles: DetallesCruce
}

type ErroresViaje = Partial<Record<'rutaId' | 'fecha' | 'hora' | 'busId' | 'conductorId', string>>

function posPorcentaje(minutos: number): number {
  const acotado = Math.max(HORA_INICIO_AGENDA, Math.min(HORA_FIN_AGENDA, minutos))
  return ((acotado - HORA_INICIO_AGENDA) / RANGO_AGENDA) * 100
}

function BarraPista({
  etiqueta,
  viajes,
  propuesto,
  crucePropuesto,
}: {
  etiqueta: string
  viajes: ViajeAdmin[]
  propuesto: { inicio: number; fin: number } | null
  crucePropuesto: boolean
}) {
  return (
    <div className="grid grid-cols-[120px_1fr] items-center gap-3">
      <p className="truncate text-sm font-bold text-oscuro" title={etiqueta}>
        {etiqueta}
      </p>
      <div className="relative h-11 overflow-hidden rounded-campo bg-fondo border border-borde/70">
        {viajes.map((v) => {
          const { inicio: ini, fin } = intervaloViajeMinutos(v.salida, v.llegada)
          const left = posPorcentaje(ini)
          const width = Math.max(4, posPorcentaje(fin) - left)
          return (
            <div
              key={v.id}
              title={`${v.origen} → ${v.destino} (${formatearHora(v.salida)} – ${formatearHora(v.llegada)})`}
              style={{ left: `${left}%`, width: `${width}%` }}
              className="absolute top-1.5 bottom-1.5 flex items-center justify-center overflow-hidden rounded-lg bg-azul px-1.5 text-[11px] font-bold text-white"
            >
              <span className="truncate">{formatearHora(v.salida).replace(/\s[ap]\.\sm\./, '')}</span>
            </div>
          )
        })}

        {propuesto && (
          <div
            style={{
              left: `${posPorcentaje(propuesto.inicio)}%`,
              width: `${Math.max(5, posPorcentaje(propuesto.fin) - posPorcentaje(propuesto.inicio))}%`,
            }}
            className={`absolute top-1 bottom-1 flex items-center justify-center rounded-lg border-2 px-1 text-[11px] font-extrabold ${
              crucePropuesto
                ? 'border-rojo bg-rojo-claro/90 text-rojo'
                : 'border-dashed border-verde bg-verde-claro/90 text-verde'
            }`}
          >
            <span className="truncate">{crucePropuesto ? 'Nuevo' : 'Nuevo ✓'}</span>
          </div>
        )}
      </div>
    </div>
  )
}

export function AdminViajes() {
  const rutasQuery = useRutasAdmin()
  const busesQuery = useBusesAdmin()
  const conductoresQuery = useConductoresAdmin()
  const programarViaje = useProgramarViaje()

  const [rutaIdSeleccionada, setRutaIdSeleccionada] = useState('')
  const [fecha, setFecha] = useState(() => hoyIso())
  const [hora, setHora] = useState('08:00')
  const [busIdSeleccionado, setBusIdSeleccionado] = useState('')
  const [conductorIdSeleccionado, setConductorIdSeleccionado] = useState('')

  const [erroresCampo, setErroresCampo] = useState<ErroresViaje>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [conflicto, setConflicto] = useState<ConflictoCruceState | null>(null)
  const [exito, setExito] = useState<string | null>(null)

  const rutasActivas = useMemo(
    () => (rutasQuery.data ?? []).filter((r) => r.activa),
    [rutasQuery.data],
  )
  const buses = useMemo(() => busesQuery.data ?? [], [busesQuery.data])
  const conductores = useMemo(() => conductoresQuery.data ?? [], [conductoresQuery.data])

  const rutaId = rutaIdSeleccionada || rutasActivas[0]?.id || ''
  const busOperativo = buses.find((b) => b.estado !== 'mantenimiento') ?? buses[0]
  const busId = busIdSeleccionado || busOperativo?.id || ''
  const conductorId = conductorIdSeleccionado || conductores[0]?.id || ''

  const viajesDiaQuery = useViajesAdmin(fecha)
  const viajesDia = useMemo(() => viajesDiaQuery.data ?? [], [viajesDiaQuery.data])

  const rutaActual = rutasActivas.find((r) => r.id === rutaId)
  const busActual = buses.find((b) => b.id === busId)
  const conductorActual = conductores.find((c) => c.id === conductorId)

  const intervaloPropuesto = useMemo(() => {
    if (!rutaActual || !/^\d{2}:\d{2}$/.test(hora)) return null
    const [hh, mm] = hora.split(':').map(Number)
    const inicio = hh * 60 + mm
    return { inicio, fin: inicio + rutaActual.duracionMin }
  }, [rutaActual, hora])

  const viajesBus = useMemo(
    () => viajesDia.filter((v) => v.busId === busId),
    [viajesDia, busId],
  )
  const viajesConductor = useMemo(
    () => viajesDia.filter((v) => v.conductorId === conductorId),
    [viajesDia, conductorId],
  )

  const cruceVisualBus = useMemo(() => {
    if (!intervaloPropuesto) return false
    return viajesBus.some((v) => {
      const { inicio, fin } = intervaloViajeMinutos(v.salida, v.llegada)
      return seSolapan(inicio, fin, intervaloPropuesto.inicio, intervaloPropuesto.fin)
    })
  }, [viajesBus, intervaloPropuesto])

  const cruceVisualConductor = useMemo(() => {
    if (!intervaloPropuesto) return false
    return viajesConductor.some((v) => {
      const { inicio, fin } = intervaloViajeMinutos(v.salida, v.llegada)
      return seSolapan(inicio, fin, intervaloPropuesto.inicio, intervaloPropuesto.fin)
    })
  }, [viajesConductor, intervaloPropuesto])

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErrorGeneral(null)
    setConflicto(null)
    setExito(null)

    const locales: ErroresViaje = {}
    if (!rutaId) locales.rutaId = 'Elige una ruta.'
    if (!fecha) locales.fecha = 'Indica la fecha.'
    if (!hora) locales.hora = 'Indica la hora.'
    if (!busId) locales.busId = 'Elige un bus.'
    if (!conductorId) locales.conductorId = 'Elige un conductor.'
    if (Object.keys(locales).length > 0) {
      setErroresCampo(locales)
      return
    }
    setErroresCampo({})

    try {
      const creado = await programarViaje.mutateAsync({
        rutaId,
        fecha,
        hora,
        busId,
        conductorId,
      })
      setExito(
        `Viaje programado: ${creado.origen} → ${creado.destino} a las ${formatearHora(creado.salida)} (Bus N.º ${creado.busNumero}).`,
      )
    } catch (err) {
      const parsed = leerErrorApi(err)
      if (
        (parsed.codigo === 'CRUCE_BUS' || parsed.codigo === 'CRUCE_CONDUCTOR') &&
        esDetallesCruce(parsed.detalles)
      ) {
        setConflicto({
          codigo: parsed.codigo,
          mensaje: parsed.mensaje,
          detalles: parsed.detalles,
        })
        return
      }
      const detalles = parsed.detalles ?? {}
      const nuevos: ErroresViaje = {}
      if (typeof detalles.rutaId === 'string') nuevos.rutaId = detalles.rutaId
      if (typeof detalles.fecha === 'string') nuevos.fecha = detalles.fecha
      if (typeof detalles.hora === 'string') nuevos.hora = detalles.hora
      if (typeof detalles.busId === 'string') nuevos.busId = detalles.busId
      if (typeof detalles.conductorId === 'string') nuevos.conductorId = detalles.conductorId
      setErroresCampo(nuevos)
      if (Object.keys(nuevos).length === 0) {
        setErrorGeneral(parsed.mensaje)
      }
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1140px]">
      <div>
        <h1 className="text-[32px] leading-tight font-extrabold text-oscuro">Programar viaje</h1>
        <p className="mt-1 text-[15px] text-gris">
          Cada viaje lleva un solo bus y un solo conductor, sin cruces de horario.
        </p>
      </div>

      <div className="mt-7 grid items-start gap-6 xl:grid-cols-[420px_1fr]">
        <Tarjeta className="p-6">
          <form onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" noValidate>
            <Campo etiqueta="Ruta" htmlFor="viaje-ruta" error={erroresCampo.rutaId}>
              <Selector
                id="viaje-ruta"
                value={rutaId}
                onChange={(e) => {
                  setRutaIdSeleccionada(e.target.value)
                  setConflicto(null)
                }}
                conError={Boolean(erroresCampo.rutaId)}
              >
                {rutasActivas.length === 0 && <option value="">Sin rutas activas</option>}
                {rutasActivas.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.origen} → {r.destino} ({formatearDuracion(r.duracionMin)})
                  </option>
                ))}
              </Selector>
            </Campo>

            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Fecha" htmlFor="viaje-fecha" error={erroresCampo.fecha}>
                <Entrada
                  id="viaje-fecha"
                  type="date"
                  value={fecha}
                  onChange={(e) => {
                    setFecha(e.target.value)
                    setConflicto(null)
                  }}
                  conError={Boolean(erroresCampo.fecha)}
                />
              </Campo>

              <Campo etiqueta="Hora de salida" htmlFor="viaje-hora" error={erroresCampo.hora}>
                <Entrada
                  id="viaje-hora"
                  type="time"
                  value={hora}
                  onChange={(e) => {
                    setHora(e.target.value)
                    setConflicto(null)
                  }}
                  conError={Boolean(erroresCampo.hora)}
                />
              </Campo>
            </div>

            <Campo etiqueta="Bus" htmlFor="viaje-bus" error={erroresCampo.busId}>
              <Selector
                id="viaje-bus"
                value={busId}
                onChange={(e) => {
                  setBusIdSeleccionado(e.target.value)
                  setConflicto(null)
                }}
                conError={Boolean(erroresCampo.busId) || conflicto?.codigo === 'CRUCE_BUS'}
              >
                {buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    N.º {b.numero} · {b.capacidad} sillas
                    {b.estado === 'mantenimiento' ? ' (Mantenimiento)' : ''}
                  </option>
                ))}
              </Selector>
            </Campo>

            {conflicto?.codigo === 'CRUCE_BUS' && (
              <div className="flex flex-col gap-2.5">
                <Aviso tono="error" titulo="Cruce de horario en el bus">
                  <p>
                    {conflicto.mensaje} Viaje #{conflicto.detalles.conflicto.viajeId}:{' '}
                    <strong>
                      {formatearHora(conflicto.detalles.conflicto.salida)} a{' '}
                      {formatearHora(conflicto.detalles.conflicto.llegada)}
                    </strong>
                    . Elige otra hora u otro bus.
                  </p>
                </Aviso>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gris">
                  <span>Libres a esa hora:</span>
                  {conflicto.detalles.busesLibres.length === 0 ? (
                    <span>Ninguno disponible</span>
                  ) : (
                    conflicto.detalles.busesLibres.map((libre) => (
                      <button
                        key={libre.id}
                        type="button"
                        onClick={() => {
                          setBusIdSeleccionado(libre.id)
                          setConflicto(null)
                        }}
                        className="rounded-full bg-verde-claro px-3 py-1 font-bold text-verde transition-colors hover:bg-[#d1fadf]"
                      >
                        N.º {libre.numero}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            <Campo etiqueta="Conductor" htmlFor="viaje-conductor" error={erroresCampo.conductorId}>
              <Selector
                id="viaje-conductor"
                value={conductorId}
                onChange={(e) => {
                  setConductorIdSeleccionado(e.target.value)
                  setConflicto(null)
                }}
                conError={Boolean(erroresCampo.conductorId) || conflicto?.codigo === 'CRUCE_CONDUCTOR'}
              >
                {conductores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombres} {c.apellidos}
                  </option>
                ))}
              </Selector>
            </Campo>

            {conflicto?.codigo === 'CRUCE_CONDUCTOR' && (
              <div className="flex flex-col gap-2.5">
                <Aviso tono="error" titulo="Cruce de horario en el conductor">
                  <p>
                    {conflicto.mensaje} Viaje #{conflicto.detalles.conflicto.viajeId}:{' '}
                    <strong>
                      {formatearHora(conflicto.detalles.conflicto.salida)} a{' '}
                      {formatearHora(conflicto.detalles.conflicto.llegada)}
                    </strong>
                    . Elige otra hora u otro conductor.
                  </p>
                </Aviso>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gris">
                  <span>Libres a esa hora:</span>
                  {conflicto.detalles.conductoresLibres.length === 0 ? (
                    <span>Ninguno disponible</span>
                  ) : (
                    conflicto.detalles.conductoresLibres.map((libre) => (
                      <button
                        key={libre.id}
                        type="button"
                        onClick={() => {
                          setConductorIdSeleccionado(libre.id)
                          setConflicto(null)
                        }}
                        className="rounded-full bg-verde-claro px-3 py-1 font-bold text-verde transition-colors hover:bg-[#d1fadf]"
                      >
                        {libre.nombre}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {errorGeneral && (
              <Aviso tono="error" titulo="No pudimos programar el viaje">
                {errorGeneral}
              </Aviso>
            )}

            {exito && (
              <Aviso tono="exito" titulo="Viaje programado">
                {exito}
              </Aviso>
            )}

            <Boton type="submit" anchoCompleto cargando={programarViaje.isPending} className="mt-1">
              Programar viaje
            </Boton>
          </form>
        </Tarjeta>

        <div className="flex flex-col gap-5">
          <Tarjeta className="p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold capitalize text-oscuro">
                Agenda del {formatearFechaLarga(fecha)}
              </h2>
              <span className="text-xs font-semibold text-gris-claro">4 a. m. – 10 p. m.</span>
            </div>

            <div className="mt-4 grid grid-cols-[120px_1fr] items-center gap-3 text-[11px] font-semibold text-gris-claro">
              <span />
              <div className="relative h-4">
                {MARCAS_HORA.map((h) => (
                  <span
                    key={h}
                    style={{ left: `${posPorcentaje(h * 60)}%` }}
                    className="absolute -translate-x-1/2"
                  >
                    {h}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-2 flex flex-col gap-3">
              <BarraPista
                etiqueta={busActual ? `Bus N.º ${busActual.numero}` : 'Bus'}
                viajes={viajesBus}
                propuesto={intervaloPropuesto}
                crucePropuesto={cruceVisualBus}
              />
              <BarraPista
                etiqueta={
                  conductorActual
                    ? `${conductorActual.nombres} ${conductorActual.apellidos}`
                    : 'Conductor'
                }
                viajes={viajesConductor}
                propuesto={intervaloPropuesto}
                crucePropuesto={cruceVisualConductor}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-5 text-xs text-gris">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-5 rounded bg-azul" />
                Viaje programado
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-5 rounded border-2 border-dashed border-verde bg-verde-claro" />
                Nuevo viaje (libre)
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-5 rounded border-2 border-rojo bg-rojo-claro" />
                Nuevo viaje (se cruza)
              </span>
            </div>
          </Tarjeta>

          <Tarjeta className="p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-oscuro">Viajes del día</h2>
              <span className="text-xs font-semibold text-gris">
                {viajesDia.length} {viajesDia.length === 1 ? 'viaje' : 'viajes'}
              </span>
            </div>

            {viajesDiaQuery.isPending && (
              <>
                <div className="flex items-center justify-center gap-3 py-4 text-sm text-gris">
                  <Spinner />
                  Cargando agenda del día...
                </div>
                <EsqueletoLista forma="filas" filas={3} />
              </>
            )}

            {viajesDiaQuery.isError && (
              <Aviso className="mt-4" titulo="No pudimos cargar los viajes del día">
                {leerErrorApi(viajesDiaQuery.error).mensaje}
              </Aviso>
            )}

            {viajesDiaQuery.isSuccess && viajesDia.length === 0 && (
              <p className="py-8 text-center text-sm text-gris">
                No hay viajes programados para esta fecha.
              </p>
            )}

            {viajesDiaQuery.isSuccess && viajesDia.length > 0 && (
              <div className="mt-4 flex flex-col gap-2.5">
                {viajesDia.map((v) => {
                  const enConflicto = conflicto?.detalles.conflicto.viajeId === v.id
                  return (
                    <div
                      key={v.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-campo border px-4 py-3 text-sm ${
                        enConflicto
                          ? 'border-rojo bg-rojo-claro/60'
                          : 'border-borde bg-fondo/50'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-oscuro">
                          {formatearHora(v.salida)} – {formatearHora(v.llegada)} · {v.origen} → {v.destino}
                        </p>
                        <p className="text-xs text-gris">
                          Bus N.º {v.busNumero} · {v.conductorNombre}
                        </p>
                      </div>
                      {enConflicto ? (
                        <Insignia tono="rojo">En conflicto</Insignia>
                      ) : (
                        <Insignia tono="azul">Programado</Insignia>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </Tarjeta>
        </div>
      </div>
    </div>
  )
}
