import { useMemo, useState, type FormEvent } from 'react'
import { leerErrorApi } from '@/api/client'
import { Aviso } from '@/components/Aviso'
import { Boton } from '@/components/Boton'
import { Campo } from '@/components/Campo'
import { Casilla } from '@/components/Casilla'
import { Entrada } from '@/components/Entrada'
import { Icono } from '@/components/Icono'
import { Insignia } from '@/components/Insignia'
import { Spinner } from '@/components/Spinner'
import { EsqueletoLista } from '../componentes/EsqueletoLista'
import { Tarjeta } from '@/components/Tarjeta'
import { formatearDuracion } from '@/lib/fechas'
import { formatearPrecio } from '@/lib/formato'
import type { Ruta } from '@/types'
import {
  formatearDuracionInput,
  parsearDuracionMin,
  useActualizarRuta,
  useCrearRuta,
  useRutasAdmin,
} from '../hooks/useAdmin'

interface EstadoFormularioRuta {
  id: string | null
  origen: string
  destino: string
  duracion: string
  precio: string
  activa: boolean
}

const FORMULARIO_VACIO: EstadoFormularioRuta = {
  id: null,
  origen: '',
  destino: '',
  duracion: '',
  precio: '',
  activa: true,
}

type ErroresCampo = Partial<Record<'origen' | 'destino' | 'duracionMin' | 'precio', string>>

export function AdminRutas() {
  const rutasQuery = useRutasAdmin()
  const crearRuta = useCrearRuta()
  const actualizarRuta = useActualizarRuta()

  const [busqueda, setBusqueda] = useState('')
  const [form, setForm] = useState<EstadoFormularioRuta>(FORMULARIO_VACIO)
  const [erroresCampo, setErroresCampo] = useState<ErroresCampo>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [exito, setExito] = useState<string | null>(null)
  const [cambiandoId, setCambiandoId] = useState<string | null>(null)

  const ciudadesConocidas = useMemo(() => {
    const lista = new Set<string>()
    for (const r of rutasQuery.data ?? []) {
      lista.add(r.origen)
      lista.add(r.destino)
    }
    return [...lista].sort((a, b) => a.localeCompare(b, 'es'))
  }, [rutasQuery.data])

  const rutasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const todas = rutasQuery.data ?? []
    if (!q) return todas
    return todas.filter(
      (r) => r.origen.toLowerCase().includes(q) || r.destino.toLowerCase().includes(q),
    )
  }, [rutasQuery.data, busqueda])

  const cargandoEnvio = crearRuta.isPending || actualizarRuta.isPending

  const iniciarNueva = () => {
    setForm(FORMULARIO_VACIO)
    setErroresCampo({})
    setErrorGeneral(null)
    setExito(null)
  }

  const iniciarEdicion = (ruta: Ruta) => {
    setForm({
      id: ruta.id,
      origen: ruta.origen,
      destino: ruta.destino,
      duracion: formatearDuracionInput(ruta.duracionMin),
      precio: String(ruta.precio),
      activa: ruta.activa,
    })
    setErroresCampo({})
    setErrorGeneral(null)
    setExito(null)
  }

  const manejarErrorApi = (err: unknown) => {
    const parsed = leerErrorApi(err)
    const detalles = parsed.detalles ?? {}
    const nuevos: ErroresCampo = {}
    if (typeof detalles.origen === 'string') nuevos.origen = detalles.origen
    if (typeof detalles.destino === 'string') nuevos.destino = detalles.destino
    if (typeof detalles.duracionMin === 'string') nuevos.duracionMin = detalles.duracionMin
    if (typeof detalles.precio === 'string') nuevos.precio = detalles.precio
    setErroresCampo(nuevos)

    if (parsed.codigo === 'RUTA_DUPLICADA') {
      setErrorGeneral(parsed.mensaje || 'Ya existe una ruta con ese origen y destino.')
    } else if (Object.keys(nuevos).length === 0) {
      setErrorGeneral(parsed.mensaje)
    } else {
      setErrorGeneral(null)
    }
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setErrorGeneral(null)
    setExito(null)

    const origen = form.origen.trim()
    const destino = form.destino.trim()
    const duracionMin = parsearDuracionMin(form.duracion)
    const precioLimpio = Number(form.precio.replace(/\D/g, ''))

    const locales: ErroresCampo = {}
    if (!origen) locales.origen = 'Indica la ciudad de origen.'
    if (!destino) locales.destino = 'Indica la ciudad de destino.'
    if (origen && destino && origen.localeCompare(destino, 'es', { sensitivity: 'base' }) === 0) {
      locales.destino = 'El destino debe ser distinto al origen.'
    }
    if (!duracionMin) {
      locales.duracionMin = 'Usa formato h:mm (ej. 2:15) o minutos mayores que cero.'
    }
    if (!Number.isFinite(precioLimpio) || precioLimpio <= 0) {
      locales.precio = 'El precio debe ser mayor que cero.'
    }

    if (Object.keys(locales).length > 0) {
      setErroresCampo(locales)
      return
    }

    setErroresCampo({})
    const payload = {
      origen,
      destino,
      duracionMin: duracionMin!,
      precio: precioLimpio,
      activa: form.activa,
    }

    try {
      if (form.id) {
        const actualizada = await actualizarRuta.mutateAsync({ id: form.id, datos: payload })
        setExito(`Ruta ${actualizada.origen} → ${actualizada.destino} actualizada.`)
        iniciarEdicion(actualizada)
        setExito(`Ruta ${actualizada.origen} → ${actualizada.destino} actualizada.`)
      } else {
        const creada = await crearRuta.mutateAsync(payload)
        setForm(FORMULARIO_VACIO)
        setExito(`Ruta ${creada.origen} → ${creada.destino} creada.`)
      }
    } catch (err) {
      manejarErrorApi(err)
    }
  }

  const alternarActiva = async (ruta: Ruta) => {
    setErrorGeneral(null)
    setExito(null)
    setCambiandoId(ruta.id)
    try {
      const actualizada = await actualizarRuta.mutateAsync({
        id: ruta.id,
        datos: {
          origen: ruta.origen,
          destino: ruta.destino,
          duracionMin: ruta.duracionMin,
          precio: ruta.precio,
          activa: !ruta.activa,
        },
      })
      if (form.id === ruta.id) {
        setForm((prev) => ({ ...prev, activa: actualizada.activa }))
      }
      setExito(
        `Ruta ${actualizada.origen} → ${actualizada.destino} ${
          actualizada.activa ? 'activada' : 'desactivada'
        }.`,
      )
    } catch (err) {
      setErrorGeneral(leerErrorApi(err).mensaje)
    } finally {
      setCambiandoId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1140px]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-extrabold text-oscuro">Rutas</h1>
          <p className="mt-1 text-[15px] text-gris">Crea y edita los trayectos que ofrece la empresa.</p>
        </div>
        <Boton onClick={iniciarNueva}>
          <Icono nombre="mas" tamano={18} />
          Nueva ruta
        </Boton>
      </div>

      <div className="mt-7 grid items-start gap-6 xl:grid-cols-[1fr_360px]">
        <Tarjeta className="overflow-hidden p-5 sm:p-6">
          <div className="relative">
            <Icono
              nombre="buscar"
              tamano={18}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-gris-claro"
            />
            <Entrada
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por origen o destino"
              aria-label="Buscar por origen o destino"
              className="pl-10"
            />
          </div>

          {rutasQuery.isPending && (
            <>
              <div className="flex items-center justify-center gap-3 py-4 text-sm text-gris">
                <Spinner />
                Cargando rutas...
              </div>
              <EsqueletoLista forma="filas" filas={4} />
            </>
          )}

          {rutasQuery.isError && (
            <Aviso className="mt-4" titulo="No pudimos cargar las rutas">
              {leerErrorApi(rutasQuery.error).mensaje}{' '}
              <Boton variante="enlace" tamano="sm" onClick={() => void rutasQuery.refetch()}>
                Intentar de nuevo
              </Boton>
            </Aviso>
          )}

          {rutasQuery.isSuccess && (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-borde text-[11px] font-bold tracking-[0.08em] text-gris-claro uppercase">
                    <th className="pb-3 pr-4">Ruta</th>
                    <th className="pb-3 pr-4">Duración</th>
                    <th className="pb-3 pr-4">Precio</th>
                    <th className="pb-3 pr-4">Estado</th>
                    <th className="pb-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde text-sm">
                  {rutasFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-gris">
                        No hay rutas que coincidan con tu búsqueda.
                      </td>
                    </tr>
                  ) : (
                    rutasFiltradas.map((ruta) => {
                      const seleccionada = form.id === ruta.id
                      return (
                        <tr
                          key={ruta.id}
                          className={seleccionada ? 'bg-azul-claro/45' : 'hover:bg-fondo/60'}
                        >
                          <td className="py-3.5 pr-4 font-bold text-oscuro">
                            {ruta.origen} → {ruta.destino}
                          </td>
                          <td className="py-3.5 pr-4 whitespace-nowrap text-gris">
                            {formatearDuracion(ruta.duracionMin)}
                          </td>
                          <td className="py-3.5 pr-4 font-semibold whitespace-nowrap text-oscuro">
                            {formatearPrecio(ruta.precio)}
                          </td>
                          <td className="py-3.5 pr-4">
                            <Insignia tono={ruta.activa ? 'verde' : 'gris'}>
                              {ruta.activa ? 'Activa' : 'Inactiva'}
                            </Insignia>
                          </td>
                          <td className="py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <Boton variante="enlace" tamano="sm" onClick={() => iniciarEdicion(ruta)}>
                                Editar
                              </Boton>
                              <button
                                type="button"
                                disabled={cambiandoId === ruta.id}
                                onClick={() => void alternarActiva(ruta)}
                                className="text-sm font-semibold text-gris hover:text-oscuro disabled:opacity-50"
                              >
                                {cambiandoId === ruta.id
                                  ? 'Guardando...'
                                  : ruta.activa
                                    ? 'Desactivar'
                                    : 'Activar'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>

        <Tarjeta resaltada className="p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-oscuro">
              {form.id ? 'Editar ruta' : 'Nueva ruta'}
            </h2>
            {form.id && (
              <Insignia tono={form.activa ? 'verde' : 'gris'}>
                {form.activa ? 'Activa' : 'Inactiva'}
              </Insignia>
            )}
          </div>

          <form onSubmit={(e) => void enviar(e)} className="mt-5 flex flex-col gap-4" noValidate>
            <datalist id="ciudades-rutas">
              {ciudadesConocidas.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>

            <Campo etiqueta="Origen" htmlFor="ruta-origen" error={erroresCampo.origen}>
              <Entrada
                id="ruta-origen"
                list="ciudades-rutas"
                value={form.origen}
                onChange={(e) => setForm((prev) => ({ ...prev, origen: e.target.value }))}
                placeholder="Ej. Pamplona"
                conError={Boolean(erroresCampo.origen)}
              />
            </Campo>

            <Campo etiqueta="Destino" htmlFor="ruta-destino" error={erroresCampo.destino}>
              <Entrada
                id="ruta-destino"
                list="ciudades-rutas"
                value={form.destino}
                onChange={(e) => setForm((prev) => ({ ...prev, destino: e.target.value }))}
                placeholder="Ej. Bucaramanga"
                conError={Boolean(erroresCampo.destino)}
              />
            </Campo>

            <div className="grid grid-cols-2 gap-3">
              <Campo
                etiqueta="Duración aprox."
                htmlFor="ruta-duracion"
                error={erroresCampo.duracionMin}
                ayuda="h:mm o minutos"
              >
                <Entrada
                  id="ruta-duracion"
                  value={form.duracion}
                  onChange={(e) => setForm((prev) => ({ ...prev, duracion: e.target.value }))}
                  placeholder="2:15"
                  conError={Boolean(erroresCampo.duracionMin)}
                />
              </Campo>

              <Campo etiqueta="Precio (COP)" htmlFor="ruta-precio" error={erroresCampo.precio}>
                <Entrada
                  id="ruta-precio"
                  inputMode="numeric"
                  value={form.precio}
                  onChange={(e) => setForm((prev) => ({ ...prev, precio: e.target.value }))}
                  placeholder="$ 35000"
                  conError={Boolean(erroresCampo.precio)}
                />
              </Campo>
            </div>

            <Casilla
              etiqueta="Ruta activa (visible para viajeros)"
              checked={form.activa}
              onChange={(e) => setForm((prev) => ({ ...prev, activa: e.target.checked }))}
            />

            {errorGeneral && (
              <Aviso tono="error" titulo="No pudimos guardar la ruta">
                {errorGeneral}
              </Aviso>
            )}

            {exito && (
              <Aviso tono="exito" titulo="Cambios guardados">
                {exito}
              </Aviso>
            )}

            <div className="mt-1 grid grid-cols-2 gap-3">
              <Boton variante="secundario" onClick={iniciarNueva} disabled={cargandoEnvio}>
                Cancelar
              </Boton>
              <Boton type="submit" cargando={cargandoEnvio}>
                {form.id ? 'Guardar cambios' : 'Guardar ruta'}
              </Boton>
            </div>
          </form>
        </Tarjeta>
      </div>
    </div>
  )
}
