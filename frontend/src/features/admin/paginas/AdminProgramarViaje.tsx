import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { Icono } from '@/components/Icono'
import { Selector } from '@/components/Selector'
import { Tarjeta } from '@/components/Tarjeta'
import { dayjs, formatearDuracion, formatearFechaLarga, formatearHora, hoyIso, ZONA_COLOMBIA } from '@/lib/fechas'
import { iniciales } from '@/lib/formato'
import type { DetallesCruce, ViajeAdmin } from '@/types'
import { AvisoCruce } from '../componentes/AvisoCruce'
import { AvisoOcupado } from '../componentes/AvisoOcupado'
import { EncabezadoPagina } from '../componentes/EncabezadoPagina'
import type { DatosFilaTablero, ViajeTablero } from '../componentes/FilaTablero'
import { ResumenViaje } from '../componentes/ResumenViaje'
import { SelectorHora } from '../componentes/SelectorHora'
import { SugerenciasHora } from '../componentes/SugerenciasHora'
import { TableroDisponibilidad, type PestanaTablero, type PieTablero } from '../componentes/TableroDisponibilidad'
import {
  esDetallesCruce,
  seSolapan,
  useBusesAdmin,
  useConductoresAdmin,
  useProgramarViaje,
  useRutasAdmin,
  useViajesAdmin,
} from '../hooks/useAdmin'
import { HORA_INICIO, LIMITE_LIBRE, rangoFrase } from '../tablero'
import { estadoDeViaje, horaLegible, minutosDeHora, minutosDelDia } from '../utilidades'

const DIA = 24 * 60
const ULTIMA_HORA = DIA - 15
/** Cuántas horas libres se sugieren bajo el campo de hora */
const SUGERENCIAS = 5
/** Desde qué hora se buscan sugerencias en un día futuro */
const INICIO_SUGERENCIAS = 4 * 60

/** 375 → "06:15" (valor de <input type="time">) */
const aHoraCampo = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const HORA_CAMPO = /^([01]\d|2[0-3]):[0-5]\d$/
/** Siguiente cuarto de hora estrictamente posterior a `min` */
const siguienteCuarto = (min: number) => Math.floor(min / 15) * 15 + 15

// Las horas terminan en "a. m."/"p. m.": ese punto cierra la frase (sin "..").
const ahoraEnMinutos = () => {
  const d = dayjs().tz(ZONA_COLOMBIA)
  return d.hour() * 60 + d.minute()
}

/** Hoy: el próximo cuarto de hora (mínimo 8:00 a. m.); vacío si ya no queda tiempo en el día. */
function horaInicial(): string {
  const ahora = ahoraEnMinutos()
  if (ahora < 8 * 60) return '08:00'
  const siguiente = siguienteCuarto(ahora)
  return siguiente <= ULTIMA_HORA ? aHoraCampo(siguiente) : ''
}

type Campos = 'rutaId' | 'fecha' | 'hora' | 'busId' | 'conductorId'
type Errores = Partial<Record<Campos, string>>

interface Cruce {
  tipo: 'bus' | 'conductor'
  mensaje: string
  detalles: DetallesCruce
}

interface Intervalo {
  inicio: number
  fin: number
}

const intervaloDe = (v: ViajeAdmin): Intervalo => {
  const inicio = minutosDelDia(v.salida)
  return { inicio, fin: inicio + Math.max(0, dayjs(v.llegada).diff(dayjs(v.salida), 'minute')) }
}

/** Primer viaje del día que se cruza con el intervalo nuevo. */
const cruceCon = (viajes: ViajeAdmin[], nuevo: Intervalo | null) =>
  nuevo ? viajes.find((v) => {
    const i = intervaloDe(v)
    return seSolapan(i.inicio, i.fin, nuevo.inicio, nuevo.fin)
  }) : undefined

const ocupadoTexto = (v: ViajeAdmin) => `Ocupado de ${formatearHora(v.salida)} a ${formatearHora(v.llegada)}`

/** Formulario para programar un viaje: ruta, fecha, hora, bus y conductor sin cruces de horario. */
export function AdminProgramarViaje() {
  const rutasQuery = useRutasAdmin()
  const busesQuery = useBusesAdmin()
  const conductoresQuery = useConductoresAdmin()
  const programar = useProgramarViaje()

  const [rutaSel, setRutaSel] = useState('')
  const [fecha, setFecha] = useState(() => hoyIso())
  const [hora, setHora] = useState(horaInicial)
  const [busSel, setBusSel] = useState('')
  const [conductorSel, setConductorSel] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [cruce, setCruce] = useState<Cruce | null>(null)
  const [exito, setExito] = useState<{ texto: string; detalle: string } | null>(null)

  const hoy = hoyIso()
  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha >= hoy
  const esHoy = fecha === hoy
  const ahora = ahoraEnMinutos()
  const horaValida = HORA_CAMPO.test(hora)
  const horaPasada = esHoy && horaValida && minutosDeHora(hora) <= ahora

  const viajesQuery = useViajesAdmin(fechaValida ? fecha : '')
  const viajesDia = useMemo(
    () => (viajesQuery.data ?? []).filter((v) => estadoDeViaje(v) !== 'cancelado'),
    [viajesQuery.data],
  )

  const rutas = useMemo(() => (rutasQuery.data ?? []).filter((r) => r.activa), [rutasQuery.data])
  const buses = useMemo(() => busesQuery.data ?? [], [busesQuery.data])
  const conductores = useMemo(() => conductoresQuery.data ?? [], [conductoresQuery.data])

  const ruta = rutas.find((r) => r.id === rutaSel) ?? rutas[0]
  const nuevo: Intervalo | null =
    ruta && horaValida ? { inicio: minutosDeHora(hora), fin: minutosDeHora(hora) + ruta.duracionMin } : null

  const busOperativo = (estado: string) => estado !== 'mantenimiento' && estado !== 'inactivo'
  const viajesDeBus = (id: string) => viajesDia.filter((v) => v.busId === id)
  const viajesDeConductor = (id: string) => viajesDia.filter((v) => v.conductorId === id)

  const busLibre = (id: string, intervalo = nuevo) => !cruceCon(viajesDeBus(id), intervalo)
  const conductorLibre = (id: string, intervalo = nuevo) => !cruceCon(viajesDeConductor(id), intervalo)

  // Orden de las listas: primero los libres, luego los ocupados y al final los fuera de servicio.
  const rangoBus = (b: (typeof buses)[number]) => (!busOperativo(b.estado) ? 2 : viajesQuery.isSuccess && !busLibre(b.id) ? 1 : 0)
  const rangoConductor = (c: (typeof conductores)[number]) =>
    c.estado === 'inactivo' ? 2 : viajesQuery.isSuccess && !conductorLibre(c.id) ? 1 : 0
  const busesOrdenados = [...buses].sort((a, b) => rangoBus(a) - rangoBus(b))
  const conductoresOrdenados = [...conductores].sort((a, b) => rangoConductor(a) - rangoConductor(b))

  // Si no se ha elegido, se propone el primero operativo y libre en ese horario.
  const busId =
    busSel ||
    buses.find((b) => busOperativo(b.estado) && busLibre(b.id))?.id ||
    buses.find((b) => busOperativo(b.estado))?.id ||
    ''
  const conductorId =
    conductorSel ||
    conductores.find((c) => c.estado !== 'inactivo' && conductorLibre(c.id))?.id ||
    conductores.find((c) => c.estado !== 'inactivo')?.id ||
    ''
  const bus = buses.find((b) => b.id === busId)
  const conductor = conductores.find((c) => c.id === conductorId)

  const choqueBus = bus ? cruceCon(viajesDeBus(bus.id), nuevo) : undefined
  const choqueConductor = conductor ? cruceCon(viajesDeConductor(conductor.id), nuevo) : undefined
  const hayCruce = Boolean(choqueBus || choqueConductor)
  const agendaLista = viajesQuery.isSuccess

  // Primer bus / conductor libre distinto del elegido (para el botón "Usar …")
  const otroBusLibre = buses.find((b) => b.id !== busId && busOperativo(b.estado) && busLibre(b.id))
  const otroConductorLibre = conductores.find((c) => c.id !== conductorId && c.estado !== 'inactivo' && conductorLibre(c.id))

  // Próximas horas (cada 15 min) en que el bus y el conductor elegidos no tienen cruces.
  const sugerencias: number[] = []
  if (ruta && bus && conductor && agendaLista && fechaValida) {
    const desde = esHoy ? siguienteCuarto(ahora) : INICIO_SUGERENCIAS
    const elegido = horaValida ? minutosDeHora(hora) : null
    const libres: number[] = []
    for (let m = desde; m <= ULTIMA_HORA; m += 15) {
      if (m === elegido) continue
      const intervalo = { inicio: m, fin: m + ruta.duracionMin }
      if (busLibre(bus.id, intervalo) && conductorLibre(conductor.id, intervalo)) libres.push(m)
    }
    const despues = libres.filter((m) => elegido === null || m > elegido)
    const antes = libres.filter((m) => elegido !== null && m < elegido).reverse()
    sugerencias.push(...[...despues, ...antes].slice(0, SUGERENCIAS).sort((a, b) => a - b))
  }

  const limpiarAvisos = () => {
    setCruce(null)
    setExito(null)
    setErrorGeneral(null)
  }

  const validarHora = (valor: string, fechaElegida = fecha) => {
    if (!HORA_CAMPO.test(valor)) return 'Indica la hora de salida.'
    const actual = ahoraEnMinutos()
    if (fechaElegida === hoyIso() && minutosDeHora(valor) <= actual) {
      return `Esa hora ya pasó. Elige una hora después de las ${horaLegible(actual)}`
    }
    return undefined
  }

  const validarFecha = (valor: string) => {
    if (!valor) return 'Indica la fecha.'
    if (valor < hoyIso()) return 'La fecha ya pasó. Elige hoy o un día futuro.'
    return undefined
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    limpiarAvisos()
    const locales: Errores = {}
    if (!ruta) locales.rutaId = 'Elige una ruta.'
    const errorFecha = validarFecha(fecha)
    if (errorFecha) locales.fecha = errorFecha
    const errorHora = validarHora(hora)
    if (errorHora) locales.hora = errorHora
    if (!busId) locales.busId = 'Elige un bus.'
    if (!conductorId) locales.conductorId = 'Elige un conductor.'
    setErrores(locales)
    if (Object.keys(locales).length > 0 || hayCruce || !ruta || !nuevo) return

    try {
      const creado = await programar.mutateAsync({ rutaId: ruta.id, fecha, hora, busId, conductorId })
      setExito({
        texto: `Viaje programado: ${creado.origen} → ${creado.destino} el ${formatearFechaLarga(fecha)} a las ${formatearHora(creado.salida)}`,
        detalle: `Bus N.º ${creado.busNumero} · ${creado.conductorNombre}`,
      })
      // Listo para programar otro: sin bus ni conductor elegidos, el formulario propone los libres.
      // Si se conservaran, el viaje recién creado aparecería como cruce consigo mismo.
      setBusSel('')
      setConductorSel('')
    } catch (err) {
      const error = leerErrorApi(err)
      // 409 del backend (p. ej. otro admin programó al mismo tiempo): se muestran sus sugerencias.
      // No se recarga la agenda aquí: las sugerencias vienen en la propia respuesta.
      if ((error.codigo === 'CRUCE_BUS' || error.codigo === 'CRUCE_CONDUCTOR') && esDetallesCruce(error.detalles)) {
        setCruce({ tipo: error.codigo === 'CRUCE_BUS' ? 'bus' : 'conductor', mensaje: error.mensaje, detalles: error.detalles })
        return
      }
      const detalles = error.detalles ?? {}
      const nuevos: Errores = {}
      for (const campo of ['rutaId', 'fecha', 'hora', 'busId', 'conductorId'] as Campos[]) {
        if (typeof detalles[campo] === 'string') nuevos[campo] = detalles[campo] as string
      }
      setErrores(nuevos)
      if (Object.keys(nuevos).length === 0) setErrorGeneral(error.mensaje)
    }
  }

  const cambiarFecha = (valor: string) => {
    setFecha(valor)
    limpiarAvisos()
    // Si pasa a ser hoy y la hora elegida ya pasó, se avisa de una vez.
    if (valor === hoyIso() && HORA_CAMPO.test(hora)) {
      const errorHora = validarHora(hora, valor)
      setErrores((p) => ({ ...p, hora: errorHora }))
    } else if (errores.hora && !validarHora(hora, valor)) {
      setErrores((p) => ({ ...p, hora: undefined }))
    }
    // El error se corrige en cuanto la fecha vuelve a ser válida, pero no se muestra letra por letra.
    if (errores.fecha && !validarFecha(valor)) setErrores((p) => ({ ...p, fecha: undefined }))
  }

  /** Clic en el tablero: elige el bus o conductor y, si se hizo clic en la pista, pone esa hora. */
  const elegirDesdeTablero = (pestana: PestanaTablero, id: string, minuto: number | null) => {
    if (pestana === 'buses') {
      setBusSel(id)
      setErrores((p) => ({ ...p, busId: undefined }))
    } else {
      setConductorSel(id)
      setErrores((p) => ({ ...p, conductorId: undefined }))
    }
    limpiarAvisos()
    if (minuto === null) return
    // Redondeada a 15 min, sin pasar del límite para que el viaje termine antes de las 10 p. m.
    const limite = Math.floor((LIMITE_LIBRE - (ruta?.duracionMin ?? 0)) / 15) * 15
    let m = Math.min(Math.round(minuto / 15) * 15, limite)
    if (esHoy) m = Math.max(m, siguienteCuarto(ahoraEnMinutos()))
    m = Math.max(m, HORA_INICIO)
    if (m > limite) return // hoy ya no cabe el viaje antes de las 10 p. m.
    setHora(aHoraCampo(m))
    setErrores((p) => ({ ...p, hora: undefined }))
  }

  // Tablero de disponibilidad: los que tienen viajes ese día y el elegido aunque no tenga.
  const viajesTexto = (n: number) => `${n} ${n === 1 ? 'viaje' : 'viajes'}`
  const bloquesDe = (vs: ViajeAdmin[], extra: (v: ViajeAdmin) => string): ViajeTablero[] =>
    vs.map((v) => ({ id: v.id, origen: v.origen, destino: v.destino, extra: extra(v), ...intervaloDe(v) }))

  const filasBuses: DatosFilaTablero[] = buses
    .filter((b) => b.id === busId || viajesDeBus(b.id).length > 0)
    .map((b) => {
      const suyos = viajesDeBus(b.id)
      return {
        id: b.id,
        sigla: 'BUS',
        titulo: `Bus N.º ${b.numero}`,
        subtitulo: `${b.placa} · ${b.capacidad} sillas · ${viajesTexto(suyos.length)}`,
        bloques: bloquesDe(suyos, (v) => `Conductor: ${v.conductorNombre}`),
        elegida: b.id === busId,
        cruza: b.id === busId && Boolean(choqueBus),
      }
    })
  const filasConductores: DatosFilaTablero[] = conductores
    .filter((c) => c.id === conductorId || viajesDeConductor(c.id).length > 0)
    .map((c) => {
      const suyos = viajesDeConductor(c.id)
      return {
        id: c.id,
        sigla: iniciales(c.nombres, c.apellidos),
        titulo: `${c.nombres} ${c.apellidos}`,
        subtitulo: `Licencia ${c.licencia} · ${viajesTexto(suyos.length)}`,
        bloques: bloquesDe(suyos, (v) => `Bus N.º ${v.busNumero}`),
        elegida: c.id === conductorId,
        cruza: c.id === conductorId && Boolean(choqueConductor),
      }
    })
  const sinViajes = {
    buses: buses.filter((b) => b.id !== busId && viajesDeBus(b.id).length === 0).length,
    conductores: conductores.filter((c) => c.id !== conductorId && viajesDeConductor(c.id).length === 0).length,
  }

  // Pie del tablero: si el bus (o conductor) elegido está libre a la hora del viaje nuevo.
  const pie: Record<PestanaTablero, PieTablero | null> = { buses: null, conductores: null }
  if (agendaLista && fechaValida && nuevo) {
    const rango = rangoFrase(nuevo.inicio, nuevo.fin)
    const paraDia = esHoy ? 'para hoy' : `para ${formatearFechaLarga(fecha)}`
    const libresTexto = (nombres: string[], ninguno: string) =>
      nombres.length === 0
        ? ninguno
        : `Libres a esa hora: ${nombres.slice(0, 6).join(', ')}${nombres.length > 6 ? ` y ${nombres.length - 6} más` : ''}.`
    if (bus) {
      pie.buses = choqueBus
        ? {
            libre: false,
            titulo: `Bus N.º ${bus.numero} no está libre de ${rango}`,
            detalle: libresTexto(
              buses.filter((b) => b.id !== bus.id && busOperativo(b.estado) && busLibre(b.id)).map((b) => `N.º ${b.numero}`),
              'No hay otro bus libre a esa hora.',
            ),
          }
        : { libre: true, titulo: `Bus N.º ${bus.numero} está libre de ${rango}`, detalle: `Puedes programar el viaje con este bus ${paraDia}.` }
    }
    if (conductor) {
      const nombre = `${conductor.nombres} ${conductor.apellidos}`
      pie.conductores = choqueConductor
        ? {
            libre: false,
            titulo: `${nombre} no está libre de ${rango}`,
            detalle: libresTexto(
              conductores
                .filter((c) => c.id !== conductor.id && c.estado !== 'inactivo' && conductorLibre(c.id))
                .map((c) => `${c.nombres} ${c.apellidos}`),
              'No hay otro conductor libre a esa hora.',
            ),
          }
        : { libre: true, titulo: `${nombre} está libre de ${rango}`, detalle: `Puedes programar el viaje con este conductor ${paraDia}.` }
    }
  }

  const cargandoDatos = rutasQuery.isPending || busesQuery.isPending || conductoresQuery.isPending
  const errorDatos = rutasQuery.error ?? busesQuery.error ?? conductoresQuery.error

  return (
    <div className="mx-auto w-full max-w-[1140px]">
      <EncabezadoPagina
        arriba={
          <Link to="/admin/viajes" className="inline-flex items-center gap-1 font-semibold text-azul hover:underline">
            <Icono nombre="flechaIzquierda" tamano={14} />
            Volver a viajes
          </Link>
        }
        titulo="Programar viaje"
        descripcion="Cada viaje lleva un solo bus y un solo conductor, sin cruces de horario."
      />

      {errorDatos && (
        <Aviso className="mt-6" titulo="No pudimos cargar rutas, buses o conductores">
          {leerErrorApi(errorDatos).mensaje}
        </Aviso>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Tarjeta className="p-6">
          <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4" aria-label="Programar viaje">
            <Campo etiqueta="Ruta" htmlFor="viaje-ruta" error={errores.rutaId}>
              <Selector
                id="viaje-ruta"
                value={ruta?.id ?? ''}
                disabled={cargandoDatos}
                onChange={(e) => {
                  setRutaSel(e.target.value)
                  limpiarAvisos()
                }}
                conError={Boolean(errores.rutaId)}
              >
                {rutas.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.origen} → {r.destino} ({formatearDuracion(r.duracionMin)})
                  </option>
                ))}
              </Selector>
            </Campo>

            <div className="grid gap-4 sm:grid-cols-2">
              <Campo etiqueta="Fecha" htmlFor="viaje-fecha" error={errores.fecha}>
                <Entrada
                  id="viaje-fecha"
                  type="date"
                  min={hoy}
                  value={fecha}
                  onChange={(e) => cambiarFecha(e.target.value)}
                  onBlur={(e) => setErrores((p) => ({ ...p, fecha: validarFecha(e.target.value) }))}
                  conError={Boolean(errores.fecha)}
                />
              </Campo>
              <Campo
                etiqueta="Hora de salida"
                htmlFor="viaje-hora"
                error={errores.hora}
                ayuda={esHoy ? `Es hoy: elige una hora después de las ${horaLegible(ahora)}` : 'Hora, minutos y a. m./p. m.'}
              >
                <SelectorHora
                  id="viaje-hora"
                  valor={hora}
                  hastaBloqueada={esHoy ? ahora : null}
                  conError={Boolean(errores.hora)}
                  describedBy={errores.hora ? 'viaje-hora-error' : undefined}
                  onCambiar={(valor) => {
                    setHora(valor)
                    limpiarAvisos()
                    if (errores.hora && !validarHora(valor)) setErrores((p) => ({ ...p, hora: undefined }))
                  }}
                  // Cerrar el panel equivale a salir del campo: ahí se valida.
                  onCerrar={(valor) => setErrores((p) => ({ ...p, hora: validarHora(valor) }))}
                />
              </Campo>
            </div>
            {ruta && bus && conductor && agendaLista && fechaValida ? (
              <div className="-mt-1">
                <SugerenciasHora
                  horas={sugerencias}
                  onElegir={(m) => {
                    setHora(aHoraCampo(m))
                    setErrores((p) => ({ ...p, hora: undefined }))
                    limpiarAvisos()
                  }}
                />
              </div>
            ) : null}

            <div className="flex items-center justify-between rounded-campo bg-azul-claro px-4 py-3 text-sm">
              <span className="font-semibold text-azul">Llegada estimada</span>
              <span className="text-oscuro">
                <b className="text-base">{nuevo ? horaLegible(nuevo.fin % (24 * 60)) : '—'}</b>
                {ruta && <span className="text-gris"> ({formatearDuracion(ruta.duracionMin)})</span>}
                {nuevo && nuevo.fin >= 24 * 60 && <span className="text-gris"> · día siguiente</span>}
              </span>
            </div>

            <Campo etiqueta="Bus" htmlFor="viaje-bus" error={errores.busId}>
              <Selector
                id="viaje-bus"
                value={busId}
                disabled={cargandoDatos}
                onChange={(e) => {
                  setBusSel(e.target.value)
                  setErrores((p) => ({ ...p, busId: undefined }))
                  limpiarAvisos()
                }}
                conError={Boolean(errores.busId) || Boolean(choqueBus) || cruce?.tipo === 'bus'}
              >
                {busesOrdenados.map((b) => {
                  const choque = cruceCon(viajesDeBus(b.id), nuevo)
                  const operativo = busOperativo(b.estado)
                  const estado = !operativo
                    ? b.estado === 'mantenimiento' ? 'En mantenimiento' : 'Inactivo'
                    : !agendaLista ? 'Consultando…' : choque ? ocupadoTexto(choque) : 'Disponible'
                  return (
                    <option key={b.id} value={b.id} disabled={!operativo || (agendaLista && Boolean(choque))}>
                      N.º {b.numero} · {b.placa} — {estado}
                    </option>
                  )
                })}
              </Selector>
            </Campo>
            {agendaLista && bus && choqueBus && cruce?.tipo !== 'bus' && (
              <AvisoOcupado
                texto={`El bus N.º ${bus.numero} está ocupado de ${formatearHora(choqueBus.salida)} a ${formatearHora(choqueBus.llegada)}.`}
                alternativa={otroBusLibre ? { id: otroBusLibre.id, texto: `N.º ${otroBusLibre.numero}` } : null}
                sinAlternativa="No hay otro bus libre a esa hora."
                onUsar={(id) => {
                  setBusSel(id)
                  limpiarAvisos()
                }}
              />
            )}
            {cruce?.tipo === 'bus' && (
              <AvisoCruce
                tipo="bus"
                mensaje={cruce.mensaje}
                detalles={cruce.detalles}
                onElegir={(id) => {
                  setBusSel(id)
                  setCruce(null)
                }}
              />
            )}

            <Campo etiqueta="Conductor" htmlFor="viaje-conductor" error={errores.conductorId}>
              <Selector
                id="viaje-conductor"
                value={conductorId}
                disabled={cargandoDatos}
                onChange={(e) => {
                  setConductorSel(e.target.value)
                  setErrores((p) => ({ ...p, conductorId: undefined }))
                  limpiarAvisos()
                }}
                conError={Boolean(errores.conductorId) || Boolean(choqueConductor) || cruce?.tipo === 'conductor'}
              >
                {conductoresOrdenados.map((c) => {
                  const choque = cruceCon(viajesDeConductor(c.id), nuevo)
                  const inactivo = c.estado === 'inactivo'
                  const estado = inactivo ? 'Inactivo' : !agendaLista ? 'Consultando…' : choque ? ocupadoTexto(choque) : 'Disponible'
                  return (
                    <option key={c.id} value={c.id} disabled={inactivo || (agendaLista && Boolean(choque))}>
                      {c.nombres} {c.apellidos} — {estado}
                    </option>
                  )
                })}
              </Selector>
            </Campo>
            {agendaLista && conductor && choqueConductor && cruce?.tipo !== 'conductor' && (
              <AvisoOcupado
                texto={`${conductor.nombres} ${conductor.apellidos} está ocupado de ${formatearHora(choqueConductor.salida)} a ${formatearHora(choqueConductor.llegada)}.`}
                alternativa={
                  otroConductorLibre
                    ? { id: otroConductorLibre.id, texto: `${otroConductorLibre.nombres} ${otroConductorLibre.apellidos}` }
                    : null
                }
                sinAlternativa="No hay otro conductor libre a esa hora."
                onUsar={(id) => {
                  setConductorSel(id)
                  limpiarAvisos()
                }}
              />
            )}
            {cruce?.tipo === 'conductor' && (
              <AvisoCruce
                tipo="conductor"
                mensaje={cruce.mensaje}
                detalles={cruce.detalles}
                onElegir={(id) => {
                  setConductorSel(id)
                  setCruce(null)
                }}
              />
            )}

            {errorGeneral && (
              <Aviso tono="error" titulo="No pudimos programar el viaje">
                {errorGeneral}
              </Aviso>
            )}
            {exito && (
              <Aviso tono="exito" titulo="Viaje programado">
                <p>{exito.texto}</p>
                <p className="font-semibold">{exito.detalle}</p>
              </Aviso>
            )}

            <Boton
              type="submit"
              anchoCompleto
              tamano="lg"
              cargando={programar.isPending}
              disabled={hayCruce || !agendaLista || cargandoDatos || !horaValida || horaPasada}
            >
              Programar viaje
            </Boton>
          </form>
        </Tarjeta>

        <div className="flex flex-col gap-4">
          <ResumenViaje
            origen={ruta?.origen}
            destino={ruta?.destino}
            fecha={fechaValida ? fecha : ''}
            salida={nuevo?.inicio ?? null}
            duracionMin={ruta?.duracionMin}
            bus={bus ? `N.º ${bus.numero} (${bus.placa})` : undefined}
            conductor={conductor ? `${conductor.nombres} ${conductor.apellidos}` : undefined}
          />
          {agendaLista && bus && conductor && (
            <div
              role="status"
              className={`flex items-start gap-3 rounded-campo px-4 py-3 text-sm font-semibold ${
                hayCruce ? 'bg-rojo-claro text-rojo' : 'bg-verde-claro text-verde'
              }`}
            >
              <span
                className={`mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-white ${
                  hayCruce ? 'bg-[#f04438]' : 'bg-[#17b26a]'
                }`}
                aria-hidden="true"
              >
                <Icono nombre={hayCruce ? 'x' : 'check'} tamano={12} strokeWidth={3} />
              </span>
              <span>
                {!hayCruce && 'El bus y el conductor están libres en ese horario.'}
                {choqueBus && <span className="block">El bus N.º {bus.numero} ya tiene un viaje de {formatearHora(choqueBus.salida)} a {formatearHora(choqueBus.llegada)}.</span>}
                {choqueConductor && (
                  <span className="block">
                    {conductor.nombres} {conductor.apellidos} ya tiene un viaje de {formatearHora(choqueConductor.salida)} a{' '}
                    {formatearHora(choqueConductor.llegada)}.
                  </span>
                )}
                {hayCruce && <span className="block font-medium">Cambia la hora, el bus o el conductor para poder programarlo.</span>}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6">
        {viajesQuery.isError ? (
          <Aviso titulo="No pudimos cargar la agenda del día">{leerErrorApi(viajesQuery.error).mensaje}</Aviso>
        ) : (
          <TableroDisponibilidad
            fecha={fechaValida ? fecha : ''}
            hoy={hoy}
            onCambiarFecha={cambiarFecha}
            cargando={!agendaLista}
            actualizando={viajesQuery.isFetching && agendaLista}
            buses={agendaLista ? filasBuses : []}
            conductores={agendaLista ? filasConductores : []}
            sinViajes={sinViajes}
            nuevo={agendaLista && nuevo && ruta ? { ...nuevo, origen: ruta.origen, destino: ruta.destino } : null}
            pie={pie}
            ahora={esHoy ? ahora : null}
            onElegir={elegirDesdeTablero}
          />
        )}
      </div>
    </div>
  )
}
