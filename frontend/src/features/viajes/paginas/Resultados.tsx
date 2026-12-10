import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Aviso } from '@/components/Aviso'
import { Contenedor } from '@/components/Contenedor'
import { formatearFechaLarga } from '@/lib/fechas'
import { leerErrorApi } from '@/api/client'
import { EncabezadoResultados } from '../componentes/EncabezadoResultados'
import { FiltrosHorario } from '../componentes/FiltrosHorario'
import { SinCoincidencias } from '../componentes/SinCoincidencias'
import { SinViajes } from '../componentes/SinViajes'
import { TarjetaViaje } from '../componentes/TarjetaViaje'
import { TarjetaViajeCargando } from '../componentes/TarjetaViajeCargando'
import { franjaDe, franjas, type Franja } from '../franjas'
import { urlResultados, useBusquedaUrl } from '../hooks/useBusquedaUrl'
import { useViajes } from '../hooks/useConsultas'

const todasLasFranjas = franjas.map((f) => f.id)

export function Resultados() {
  const busqueda = useBusquedaUrl()
  const navigate = useNavigate()
  const viajes = useViajes(busqueda)
  const [franjasActivas, setFranjasActivas] = useState<Franja[]>(todasLasFranjas)
  const [ocultarAgotados, setOcultarAgotados] = useState(false)

  if (!busqueda) return <Navigate to="/" replace />

  const cambiarFecha = (fecha: string) => navigate(urlResultados({ ...busqueda, fecha }))
  const quitarFiltros = () => {
    setFranjasActivas(todasLasFranjas)
    setOcultarAgotados(false)
  }

  const filtrados = (viajes.data ?? []).filter(
    (v) => franjasActivas.includes(franjaDe(v.salida)) && !(ocultarAgotados && v.sillasLibres === 0),
  )

  return (
    <>
      <EncabezadoResultados busqueda={busqueda} onCambiarFecha={cambiarFecha} />
      <Contenedor className="grid items-start gap-7 py-8 lg:grid-cols-[264px_1fr] xl:grid-cols-[290px_1fr]">
        <FiltrosHorario
          seleccionadas={franjasActivas}
          onCambiarFranja={(f, activa) =>
            setFranjasActivas((actual) => (activa ? [...actual, f] : actual.filter((x) => x !== f)))
          }
          ocultarAgotados={ocultarAgotados}
          onOcultarAgotados={setOcultarAgotados}
        />

        <section aria-live="polite" aria-busy={viajes.isPending}>
          {viajes.isPending && (
            <div className="flex flex-col gap-4">
              {Array.from({ length: 4 }, (_, i) => (
                <TarjetaViajeCargando key={i} />
              ))}
            </div>
          )}

          {viajes.isError && (
            <Aviso titulo="No pudimos cargar los viajes">{leerErrorApi(viajes.error).mensaje}</Aviso>
          )}

          {viajes.isSuccess && viajes.data.length === 0 && (
            <SinViajes busqueda={busqueda} onVerFecha={cambiarFecha} />
          )}

          {viajes.isSuccess && viajes.data.length > 0 && (
            <>
              <p className="mb-3 text-[15px] text-gris">
                <b className="text-oscuro">
                  {filtrados.length} {filtrados.length === 1 ? 'viaje' : 'viajes'}
                </b>{' '}
                para el {formatearFechaLarga(busqueda.fecha)}
              </p>
              {filtrados.length === 0 ? (
                <SinCoincidencias onQuitarFiltros={quitarFiltros} />
              ) : (
                <div className="escalonado flex flex-col gap-4">
                  {filtrados.map((v) => (
                    <TarjetaViaje key={v.id} viaje={v} />
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </Contenedor>
    </>
  )
}
