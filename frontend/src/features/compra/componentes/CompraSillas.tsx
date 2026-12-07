import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Navigate, useNavigate } from 'react-router'
import { tienePagoPendienteParaReserva } from '@/api/compra'
import { BotonEnlace } from '@/components/BotonEnlace'
import { Contenedor } from '@/components/Contenedor'
import { TarjetaEstado } from '@/components/TarjetaEstado'
import { dayjs, enBogota } from '@/lib/fechas'
import { useCompraStore } from '@/store/compraStore'
import { useSesionStore } from '@/store/sesionStore'
import { urlResultados } from '@/features/viajes/hooks/useBusquedaUrl'
import type { ViajeResumen } from '@/types'
import { ModalReservaExpirada } from './ModalReservaExpirada'
import { PanelResumenSillas } from './PanelResumenSillas'
import { ResumenTrayecto } from './ResumenTrayecto'
import { SeccionPasajeros } from './SeccionPasajeros'
import { TarjetaSillas } from './TarjetaSillas'
import { esquemaPasajeros, type DatosPasajeros } from '../esquemas'
import { useReserva } from '../hooks/useReserva'

/** Paso 1 y 2 de la compra: mapa de sillas, pasajeros y resumen con el contador. */
export function CompraSillas({ viaje }: { viaje: ViajeResumen }) {
  const navigate = useNavigate()
  const usuarioId = useSesionStore((s) => s.usuario?.id ?? null)
  const reservaGuardada = useCompraStore((s) => s.reserva)
  const pasajerosGuardados = useCompraStore((s) => s.pasajeros)
  const guardarPasajeros = useCompraStore((s) => s.guardarPasajeros)

  const sillasIniciales = reservaGuardada?.viajeId === viaje.id ? reservaGuardada.sillas : []
  const pasajeroDe = (silla: number, lista: DatosPasajeros['pasajeros']) =>
    lista.find((p) => p.silla === silla) ?? { silla, nombre: '', documento: '' }

  const {
    register,
    control,
    getValues,
    handleSubmit,
    formState: { errors },
  } = useForm<DatosPasajeros>({
    resolver: zodResolver(esquemaPasajeros),
    defaultValues: { pasajeros: sillasIniciales.map((s) => pasajeroDe(s, pasajerosGuardados)) },
  })
  const { fields, replace } = useFieldArray({ control, name: 'pasajeros' })

  // Cada silla crea (o quita) un pasajero, conservando lo ya escrito.
  const sincronizarPasajeros = (sillas: number[]) =>
    replace(sillas.map((s) => pasajeroDe(s, getValues('pasajeros'))))

  const r = useReserva(viaje.id, sincronizarPasajeros)
  const yaSalio = enBogota(viaje.salida).isBefore(dayjs())

  // Redirige únicamente si el pago pendiente guardado corresponde al viajeId/compraId activo actual de esta sesión.
  const bloqueoPagoPendiente =
    !r.vencida &&
    Boolean(r.reserva && tienePagoPendienteParaReserva(r.reserva.id, viaje.id, usuarioId))
  if (bloqueoPagoPendiente) {
    return <Navigate to="/pago/respuesta" replace />
  }

  const volver = async () => {
    await r.abandonar()
    navigate(urlResultados({ origen: viaje.origen, destino: viaje.destino, fecha: enBogota(viaje.salida).format('YYYY-MM-DD') }))
  }

  const irAPagar = handleSubmit((datos) => {
    guardarPasajeros(datos.pasajeros)
    navigate(`/compra/${viaje.id}/pago`)
  })

  return (
    <Contenedor className="py-7">
      <button type="button" onClick={() => void volver()} className="text-[15px] font-bold text-azul hover:underline">
        ← Volver a resultados
      </button>
      <div className="mt-4">
        <ResumenTrayecto viaje={viaje} />
      </div>

      {yaSalio ? (
        <div className="mt-6 rounded-tarjeta border border-borde bg-white px-6 py-12">
          <TarjetaEstado titulo="Este viaje ya salió" acciones={<BotonEnlace to="/">Buscar otro viaje</BotonEnlace>}>
            Ya no se venden sillas para este viaje.
          </TarjetaEstado>
        </div>
      ) : (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[288px_1fr_270px]">
          <TarjetaSillas
            viajeId={viaje.id}
            mias={r.sillas}
            aviso={r.aviso}
            procesando={r.procesando}
            bloqueado={r.vencida}
            onAlternar={r.alternar}
          />
          <form noValidate onSubmit={irAPagar}>
            <SeccionPasajeros campos={fields} register={register} errores={errors.pasajeros} />
          </form>
          <PanelResumenSillas
            segundos={r.segundos}
            sillas={r.sillas}
            precio={viaje.precio}
            onIrAPagar={irAPagar}
            deshabilitado={r.sillas.length === 0 || r.procesando !== null || r.vencida}
          />
        </div>
      )}

      <ModalReservaExpirada abierto={r.vencida} sillas={r.sillas} onElegirDeNuevo={r.empezarDeNuevo} />
    </Contenedor>
  )
}
