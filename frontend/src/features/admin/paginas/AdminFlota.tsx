import { useState, type FormEvent } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Entrada } from '@/components/Entrada'
import { Icono } from '@/components/Icono'
import { Insignia, type TonoInsignia } from '@/components/Insignia'
import { Modal } from '@/components/Modal'
import { Spinner } from '@/components/Spinner'
import { EsqueletoLista } from '../componentes/EsqueletoLista'
import { Tarjeta } from '@/components/Tarjeta'
import { iniciales } from '@/lib/formato'
import type { EstadoBus } from '@/types'
import {
  useBusesAdmin,
  useConductoresAdmin,
  useCrearBus,
  useCrearConductor,
} from '../hooks/useAdmin'

const ESTADO_BUS_LABEL: Record<EstadoBus, { texto: string; tono: TonoInsignia }> = {
  disponible: { texto: 'Disponible', tono: 'verde' },
  en_viaje: { texto: 'En viaje', tono: 'azul' },
  mantenimiento: { texto: 'Mantenimiento', tono: 'naranja' },
}

type ErroresBus = Partial<Record<'numero' | 'placa' | 'capacidad', string>>
type ErroresConductor = Partial<Record<'nombres' | 'apellidos' | 'licencia', string>>

export function AdminFlota() {
  const busesQuery = useBusesAdmin()
  const conductoresQuery = useConductoresAdmin()
  const crearBus = useCrearBus()
  const crearConductor = useCrearConductor()

  const [modalBusAbierto, setModalBusAbierto] = useState(false)
  const [numeroBus, setNumeroBus] = useState('')
  const [placaBus, setPlacaBus] = useState('')
  const [capacidadBus, setCapacidadBus] = useState('40')
  const [erroresBus, setErroresBus] = useState<ErroresBus>({})
  const [errorGeneralBus, setErrorGeneralBus] = useState<string | null>(null)

  const [modalConductorAbierto, setModalConductorAbierto] = useState(false)
  const [nombresCond, setNombresCond] = useState('')
  const [apellidosCond, setApellidosCond] = useState('')
  const [licenciaCond, setLicenciaCond] = useState('C2')
  const [erroresCond, setErroresCond] = useState<ErroresConductor>({})
  const [errorGeneralCond, setErrorGeneralCond] = useState<string | null>(null)

  const abrirModalBus = () => {
    setNumeroBus('')
    setPlacaBus('')
    setCapacidadBus('40')
    setErroresBus({})
    setErrorGeneralBus(null)
    setModalBusAbierto(true)
  }

  const abrirModalConductor = () => {
    setNombresCond('')
    setApellidosCond('')
    setLicenciaCond('C2')
    setErroresCond({})
    setErrorGeneralCond(null)
    setModalConductorAbierto(true)
  }

  const guardarBus = async (e: FormEvent) => {
    e.preventDefault()
    setErrorGeneralBus(null)
    const numero = numeroBus.trim()
    const placa = placaBus.trim().toUpperCase()
    const capacidad = Number(capacidadBus)

    const locales: ErroresBus = {}
    if (!numero) locales.numero = 'Indica el número del bus.'
    if (!placa) locales.placa = 'Indica la placa del bus.'
    if (!Number.isInteger(capacidad) || capacidad <= 0) {
      locales.capacidad = 'La capacidad debe ser mayor que cero.'
    }
    if (Object.keys(locales).length > 0) {
      setErroresBus(locales)
      return
    }
    setErroresBus({})

    try {
      await crearBus.mutateAsync({ numero, placa, capacidad })
      setModalBusAbierto(false)
    } catch (err) {
      const parsed = leerErrorApi(err)
      const detalles = parsed.detalles ?? {}
      const nuevos: ErroresBus = {}
      if (typeof detalles.numero === 'string') nuevos.numero = detalles.numero
      if (typeof detalles.placa === 'string') nuevos.placa = detalles.placa
      if (typeof detalles.capacidad === 'string') nuevos.capacidad = detalles.capacidad
      setErroresBus(nuevos)

      if (parsed.codigo === 'BUS_DUPLICADO') {
        setErrorGeneralBus(parsed.mensaje || 'Ya existe un bus con ese número o placa.')
      } else if (Object.keys(nuevos).length === 0) {
        setErrorGeneralBus(parsed.mensaje)
      }
    }
  }

  const guardarConductor = async (e: FormEvent) => {
    e.preventDefault()
    setErrorGeneralCond(null)
    const nombres = nombresCond.trim()
    const apellidos = apellidosCond.trim()
    const licencia = licenciaCond.trim()

    const locales: ErroresConductor = {}
    if (!nombres) locales.nombres = 'Indica los nombres del conductor.'
    if (!apellidos) locales.apellidos = 'Indica los apellidos del conductor.'
    if (!licencia) locales.licencia = 'Indica la licencia de conducción.'
    if (Object.keys(locales).length > 0) {
      setErroresCond(locales)
      return
    }
    setErroresCond({})

    try {
      await crearConductor.mutateAsync({ nombres, apellidos, licencia })
      setModalConductorAbierto(false)
    } catch (err) {
      const parsed = leerErrorApi(err)
      const detalles = parsed.detalles ?? {}
      const nuevos: ErroresConductor = {}
      if (typeof detalles.nombres === 'string') nuevos.nombres = detalles.nombres
      if (typeof detalles.apellidos === 'string') nuevos.apellidos = detalles.apellidos
      if (typeof detalles.licencia === 'string') nuevos.licencia = detalles.licencia
      setErroresCond(nuevos)
      if (Object.keys(nuevos).length === 0) {
        setErrorGeneralCond(parsed.mensaje)
      }
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1140px]">
      <div>
        <h1 className="text-[32px] leading-tight font-extrabold text-oscuro">Buses y conductores</h1>
        <p className="mt-1 text-[15px] text-gris">Los que registres aquí aparecen al programar un viaje.</p>
      </div>

      <div className="mt-7 grid items-start gap-8 xl:grid-cols-2">
        <section>
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-oscuro">Buses</h2>
            <Boton onClick={abrirModalBus}>
              <Icono nombre="mas" tamano={18} />
              Agregar bus
            </Boton>
          </div>

          {busesQuery.isPending && (
            <>
              <div className="mt-4 flex items-center justify-center gap-3 py-4 text-sm text-gris">
                <Spinner />
                Cargando buses...
              </div>
              <EsqueletoLista forma="tarjetas" filas={2} />
            </>
          )}

          {busesQuery.isError && (
            <Aviso className="mt-4" titulo="No pudimos cargar los buses">
              {leerErrorApi(busesQuery.error).mensaje}
            </Aviso>
          )}

          {busesQuery.isSuccess && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {busesQuery.data.map((bus) => {
                const badge = ESTADO_BUS_LABEL[bus.estado]
                return (
                  <Tarjeta key={bus.id} className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xl font-extrabold text-oscuro">N.º {bus.numero}</p>
                      <Insignia tono={badge.tono}>{badge.texto}</Insignia>
                    </div>
                    <span className="mt-2.5 inline-block rounded-md border border-[#facc15] bg-[#fef08a] px-2.5 py-0.5 text-xs font-extrabold tracking-wide text-oscuro">
                      {bus.placa}
                    </span>
                    <p className="mt-3 text-sm text-gris">
                      {bus.capacidad} sillas · {bus.distribucion.replace('+', ' + ')}
                    </p>
                  </Tarjeta>
                )
              })}
            </div>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-oscuro">Conductores</h2>
            <Boton onClick={abrirModalConductor}>
              <Icono nombre="mas" tamano={18} />
              Agregar conductor
            </Boton>
          </div>

          {conductoresQuery.isPending && (
            <>
              <div className="mt-4 flex items-center justify-center gap-3 py-4 text-sm text-gris">
                <Spinner />
                Cargando conductores...
              </div>
              <EsqueletoLista forma="tarjetas" filas={2} />
            </>
          )}

          {conductoresQuery.isError && (
            <Aviso className="mt-4" titulo="No pudimos cargar los conductores">
              {leerErrorApi(conductoresQuery.error).mensaje}
            </Aviso>
          )}

          {conductoresQuery.isSuccess && (
            <div className="mt-4 flex flex-col gap-3">
              {conductoresQuery.data.map((c) => {
                const enViaje = c.estado === 'en_viaje'
                const textoViajes =
                  c.viajesHoy === 0
                    ? 'Sin viajes hoy'
                    : c.viajesHoy === 1
                      ? '1 viaje hoy'
                      : `${c.viajesHoy} viajes hoy`
                return (
                  <Tarjeta key={c.id} className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-azul-claro text-sm font-bold text-azul">
                        {iniciales(c.nombres, c.apellidos)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-oscuro">
                          {c.nombres} {c.apellidos}
                        </p>
                        <p className="text-sm text-gris">
                          Licencia {c.licencia} · {textoViajes}
                        </p>
                      </div>
                    </div>
                    <Insignia tono={enViaje ? 'azul' : 'verde'}>
                      {enViaje ? 'En viaje' : 'Disponible'}
                    </Insignia>
                  </Tarjeta>
                )
              })}
            </div>
          )}
        </section>
      </div>

      <Modal
        abierto={modalBusAbierto}
        onCerrar={() => setModalBusAbierto(false)}
        titulo="Agregar bus"
        bloqueado={crearBus.isPending}
      >
        <form onSubmit={(e) => void guardarBus(e)} className="mt-5 flex flex-col gap-4" noValidate>
          <Campo etiqueta="Número interno" htmlFor="bus-numero" error={erroresBus.numero}>
            <Entrada
              id="bus-numero"
              value={numeroBus}
              onChange={(e) => setNumeroBus(e.target.value)}
              placeholder="Ej. 305"
              conError={Boolean(erroresBus.numero)}
            />
          </Campo>

          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Placa" htmlFor="bus-placa" error={erroresBus.placa}>
              <Entrada
                id="bus-placa"
                value={placaBus}
                onChange={(e) => setPlacaBus(e.target.value)}
                placeholder="Ej. TPK-305"
                conError={Boolean(erroresBus.placa)}
              />
            </Campo>

            <Campo etiqueta="Capacidad (sillas)" htmlFor="bus-capacidad" error={erroresBus.capacidad}>
              <Entrada
                id="bus-capacidad"
                type="number"
                min={1}
                value={capacidadBus}
                onChange={(e) => setCapacidadBus(e.target.value)}
                conError={Boolean(erroresBus.capacidad)}
              />
            </Campo>
          </div>

          {errorGeneralBus && (
            <Aviso tono="error" titulo="No pudimos registrar el bus">
              {errorGeneralBus}
            </Aviso>
          )}

          <div className="mt-2 grid grid-cols-2 gap-3">
            <Boton
              variante="secundario"
              onClick={() => setModalBusAbierto(false)}
              disabled={crearBus.isPending}
            >
              Cancelar
            </Boton>
            <Boton type="submit" cargando={crearBus.isPending}>
              Guardar bus
            </Boton>
          </div>
        </form>
      </Modal>

      <Modal
        abierto={modalConductorAbierto}
        onCerrar={() => setModalConductorAbierto(false)}
        titulo="Agregar conductor"
        bloqueado={crearConductor.isPending}
      >
        <form onSubmit={(e) => void guardarConductor(e)} className="mt-5 flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Nombres" htmlFor="cond-nombres" error={erroresCond.nombres}>
              <Entrada
                id="cond-nombres"
                value={nombresCond}
                onChange={(e) => setNombresCond(e.target.value)}
                placeholder="Ej. Camilo"
                conError={Boolean(erroresCond.nombres)}
              />
            </Campo>

            <Campo etiqueta="Apellidos" htmlFor="cond-apellidos" error={erroresCond.apellidos}>
              <Entrada
                id="cond-apellidos"
                value={apellidosCond}
                onChange={(e) => setApellidosCond(e.target.value)}
                placeholder="Ej. Mendoza"
                conError={Boolean(erroresCond.apellidos)}
              />
            </Campo>
          </div>

          <Campo etiqueta="Licencia" htmlFor="cond-licencia" error={erroresCond.licencia}>
            <Entrada
              id="cond-licencia"
              value={licenciaCond}
              onChange={(e) => setLicenciaCond(e.target.value)}
              placeholder="Ej. C2"
              conError={Boolean(erroresCond.licencia)}
            />
          </Campo>

          {errorGeneralCond && (
            <Aviso tono="error" titulo="No pudimos registrar el conductor">
              {errorGeneralCond}
            </Aviso>
          )}

          <div className="mt-2 grid grid-cols-2 gap-3">
            <Boton
              variante="secundario"
              onClick={() => setModalConductorAbierto(false)}
              disabled={crearConductor.isPending}
            >
              Cancelar
            </Boton>
            <Boton type="submit" cargando={crearConductor.isPending}>
              Guardar conductor
            </Boton>
          </div>
        </form>
      </Modal>
    </div>
  )
}
