import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, leerErrorApi } from '@/api/client'
import { Contenedor } from '@/components/Contenedor'
import { EnlaceVolver } from '@/components/EnlaceVolver'
import { Icono } from '@/components/Icono'
import { Insignia } from '@/components/Insignia'
import { Logo } from '@/components/Logo'
import { Spinner } from '@/components/Spinner'
import { Tarjeta } from '@/components/Tarjeta'
import { clasesBoton } from '@/components/estilosBoton'
import { formatearFechaCorta, formatearHora } from '@/lib/fechas'
import { formatearPrecio } from '@/lib/formato'

interface TiqueteVerificado {
  valido: boolean
  codigoCompra: string
  viaje: {
    origen: string
    destino: string
    salida: string
    llegada: string
    busNumero: string
    precio: number
  }
  silla: number
  pasajero: {
    nombre: string
    documento: string
  }
  estado: string
}

interface ConfigEstado {
  tono: 'verde' | 'azul' | 'rojo' | 'gris'
  etiqueta: string
  titulo: string
  descripcion: string
  icono: 'check' | 'reloj' | 'x' | 'alerta'
  fondoIcono: string
  colorIcono: string
}

const CONFIG_ESTADO: Record<string, ConfigEstado> = {
  PAGADO: {
    tono: 'verde',
    etiqueta: 'Válido para abordar',
    titulo: 'Tiquete auténtico y pagado',
    descripcion: 'El pasajero está habilitado para abordar este viaje.',
    icono: 'check',
    fondoIcono: 'bg-verde-claro',
    colorIcono: 'text-verde',
  },
  RESERVADO: {
    tono: 'azul',
    etiqueta: 'Reservado · Pendiente de pago',
    titulo: 'Reserva activa sin confirmar pago',
    descripcion: 'Este tiquete aún no cuenta con pago aprobado.',
    icono: 'reloj',
    fondoIcono: 'bg-azul-claro',
    colorIcono: 'text-azul',
  },
  CANCELADO: {
    tono: 'rojo',
    etiqueta: 'Cancelado',
    titulo: 'Tiquete cancelado',
    descripcion: 'Este tiquete fue anulado y no es válido para viajar.',
    icono: 'x',
    fondoIcono: 'bg-rojo-claro',
    colorIcono: 'text-rojo',
  },
  EXPIRADO: {
    tono: 'gris',
    etiqueta: 'Expirado',
    titulo: 'Reserva expirada',
    descripcion: 'El tiempo límite de pago venció y la silla fue liberada.',
    icono: 'reloj',
    fondoIcono: 'bg-superficie',
    colorIcono: 'text-gris',
  },
  LIBERADO: {
    tono: 'gris',
    etiqueta: 'Liberado',
    titulo: 'Tiquete no vigente',
    descripcion: 'La silla asociada a este código ya no está asignada.',
    icono: 'alerta',
    fondoIcono: 'bg-superficie',
    colorIcono: 'text-gris',
  },
}

const ESTADO_POR_DEFECTO: ConfigEstado = {
  tono: 'gris',
  etiqueta: 'No válido',
  titulo: 'Estado no habilitado',
  descripcion: 'Verifica los datos del tiquete con soporte o en taquilla.',
  icono: 'alerta',
  fondoIcono: 'bg-superficie',
  colorIcono: 'text-gris',
}

export function VerificarTiquete() {
  const [params] = useSearchParams()
  const codigo = params.get('codigo')?.trim() ?? ''
  const [datos, setDatos] = useState<TiqueteVerificado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(Boolean(codigo))

  useEffect(() => {
    if (!codigo) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDatos(null)
      setError(null)
      setCargando(false)
      return
    }

    let activo = true
    setCargando(true)
    setError(null)

    api
      .get<TiqueteVerificado>(`/verificar-tiquete?codigo=${encodeURIComponent(codigo)}`)
      .then((r) => {
        if (activo) setDatos(r.data)
      })
      .catch((e) => {
        if (!activo) return
        const err = leerErrorApi(e)
        setError(
          err.codigo === 'NO_ENCONTRADO'
            ? 'No existe ningún tiquete registrado con ese código.'
            : err.mensaje,
        )
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [codigo])

  if (cargando) {
    return (
      <Contenedor className="py-24">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <Spinner tamano={32} />
          <h1 className="mt-5 text-[22px] font-bold tracking-tight text-oscuro">
            Verificando tiquete…
          </h1>
          <p className="mt-1 text-[15px] text-gris">
            Consultando la autenticidad y estado de la compra en Kamino.
          </p>
        </div>
      </Contenedor>
    )
  }

  if (!codigo) {
    return (
      <Contenedor className="py-16">
        <EnlaceVolver a="/">Volver al inicio</EnlaceVolver>
        <div className="mx-auto mt-10 max-w-md">
          <Tarjeta className="p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-azul-claro text-azul">
              <Icono nombre="tarjeta" tamano={28} />
            </div>
            <h1 className="mt-5 text-[26px] font-bold tracking-tight text-oscuro">
              Código de tiquete requerido
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-gris">
              Escanea el código QR impreso o digital de tu tiquete para validar
              su autenticidad y los datos de abordaje.
            </p>
            <div className="mt-7 flex justify-center">
              <Link to="/" className={clasesBoton('primario')}>
                Buscar viajes
              </Link>
            </div>
          </Tarjeta>
        </div>
      </Contenedor>
    )
  }

  if (error || !datos) {
    return (
      <Contenedor className="py-16">
        <EnlaceVolver a="/">Volver al inicio</EnlaceVolver>
        <div className="mx-auto mt-10 max-w-md">
          <Tarjeta className="p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rojo-claro text-rojo">
              <Icono nombre="x" tamano={28} />
            </div>
            <div className="mt-4 flex justify-center">
              <Insignia tono="rojo">Tiquete no válido</Insignia>
            </div>
            <h1 className="mt-3 text-[26px] font-bold tracking-tight text-oscuro">
              No pudimos validar el tiquete
            </h1>
            <p className="mt-2 text-[15px] leading-relaxed text-gris">
              {error ?? 'El código consultado no corresponde a un tiquete activo.'}
            </p>
            <p className="mt-4 rounded-xl bg-superficie px-3 py-2 font-mono text-[13px] text-gris">
              Código: {codigo}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to="/mis-tiquetes" className={clasesBoton('secundario')}>
                Mis tiquetes
              </Link>
              <Link to="/" className={clasesBoton('primario')}>
                Buscar viajes
              </Link>
            </div>
          </Tarjeta>
        </div>
      </Contenedor>
    )
  }

  const estadoInfo = CONFIG_ESTADO[datos.estado] ?? ESTADO_POR_DEFECTO
  const esValido = datos.valido && datos.estado === 'PAGADO'

  return (
    <Contenedor className="py-10 sm:py-14">
      <div className="mx-auto max-w-lg">
        <EnlaceVolver a="/mis-tiquetes">Volver a mis tiquetes</EnlaceVolver>

        {/* Banner de resultado de validación */}
        <div className="mt-6 text-center">
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${estadoInfo.fondoIcono} ${estadoInfo.colorIcono}`}
          >
            <Icono nombre={estadoInfo.icono} tamano={32} />
          </div>
          <div className="mt-4 flex justify-center">
            <Insignia tono={estadoInfo.tono}>{estadoInfo.etiqueta}</Insignia>
          </div>
          <h1 className="mt-3 text-[28px] font-bold tracking-tight text-oscuro sm:text-[34px]">
            {estadoInfo.titulo}
          </h1>
          <p className="mt-1 text-[15px] text-gris">{estadoInfo.descripcion}</p>
        </div>

        {/* Tarjeta estilo pase de abordar */}
        <Tarjeta className="mt-8 overflow-hidden shadow-md">
          {/* Cabecera del tiquete */}
          <div className="flex items-center justify-between border-b border-borde bg-superficie/60 px-6 py-4">
            <Logo />
            <div className="text-right">
              <span className="block text-[11px] font-semibold tracking-wider text-gris uppercase">
                Código de compra
              </span>
              <span className="font-mono text-[15px] font-bold text-oscuro">
                {datos.codigoCompra}
              </span>
            </div>
          </div>

          {/* Bloque de ruta y horarios */}
          <div className="px-6 py-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold tracking-wider text-gris uppercase">
                  Origen
                </p>
                <p className="mt-0.5 text-[20px] font-bold text-oscuro">
                  {datos.viaje.origen}
                </p>
                <p className="mt-1 text-[14px] font-semibold text-azul tabular-nums">
                  {formatearHora(datos.viaje.salida)}
                </p>
                <p className="text-[12px] text-gris">
                  {formatearFechaCorta(datos.viaje.salida)}
                </p>
              </div>

              <div className="flex flex-col items-center text-gris">
                <Icono nombre="bus" tamano={20} className="text-azul" />
                <div className="my-1.5 h-px w-14 bg-borde sm:w-20" />
                <Icono nombre="flechaDerecha" tamano={16} />
              </div>

              <div className="text-right">
                <p className="text-[12px] font-semibold tracking-wider text-gris uppercase">
                  Destino
                </p>
                <p className="mt-0.5 text-[20px] font-bold text-oscuro">
                  {datos.viaje.destino}
                </p>
                <p className="mt-1 text-[14px] font-semibold text-oscuro tabular-nums">
                  {formatearHora(datos.viaje.llegada)}
                </p>
                <p className="text-[12px] text-gris">
                  {formatearFechaCorta(datos.viaje.llegada)}
                </p>
              </div>
            </div>

            {/* Destacado de Bus y Silla para lectura rápida en abordaje */}
            <div className="mt-6 grid grid-cols-2 gap-3 rounded-xl border border-borde bg-superficie p-4">
              <div>
                <span className="block text-[11px] font-semibold tracking-wider text-gris uppercase">
                  Vehículo
                </span>
                <span className="mt-0.5 block text-[18px] font-bold text-oscuro tabular-nums">
                  Bus N.º {datos.viaje.busNumero}
                </span>
              </div>
              <div className="border-l border-borde pl-4">
                <span className="block text-[11px] font-semibold tracking-wider text-gris uppercase">
                  Silla asignada
                </span>
                <span
                  className={`mt-0.5 block text-[22px] font-bold tabular-nums ${
                    esValido ? 'text-verde' : 'text-oscuro'
                  }`}
                >
                  #{String(datos.silla).padStart(2, '0')}
                </span>
              </div>
            </div>
          </div>

          {/* Separador tipo corte de tiquete */}
          <div className="relative flex items-center px-6">
            <div className="absolute -left-3 h-6 w-6 rounded-full border border-borde bg-fondo" />
            <div className="w-full border-t border-dashed border-borde" />
            <div className="absolute -right-3 h-6 w-6 rounded-full border border-borde bg-fondo" />
          </div>

          {/* Datos del pasajero y tarifa */}
          <dl className="space-y-3 px-6 py-6">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[13px] font-semibold tracking-wider text-gris uppercase">
                Pasajero
              </dt>
              <dd className="text-right text-[15px] font-bold text-oscuro">
                {datos.pasajero.nombre}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[13px] font-semibold tracking-wider text-gris uppercase">
                Documento
              </dt>
              <dd className="font-mono text-[15px] font-semibold text-oscuro">
                {datos.pasajero.documento}
              </dd>
            </div>
            {typeof datos.viaje.precio === 'number' && datos.viaje.precio > 0 && (
              <div className="flex items-center justify-between gap-4 border-t border-borde pt-3">
                <dt className="text-[13px] font-semibold tracking-wider text-gris uppercase">
                  Valor tiquete
                </dt>
                <dd className="text-[16px] font-bold text-oscuro tabular-nums">
                  {formatearPrecio(datos.viaje.precio)}
                </dd>
              </div>
            )}
          </dl>
        </Tarjeta>
      </div>
    </Contenedor>
  )
}