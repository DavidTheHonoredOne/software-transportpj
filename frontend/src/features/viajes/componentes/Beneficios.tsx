import { Icono } from '@/components/Icono'
import { IconoInicio } from './IconoInicio'
import { TarjetaBeneficio } from './TarjetaBeneficio'

/** Reglas del negocio contadas al viajero: reserva de 10 min, 5 pasajeros, tiquete digital y pago seguro. */
export function Beneficios() {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <TarjetaBeneficio
        icono={<Icono nombre="reloj" tamano={18} />}
        tono="azul"
        titulo="10 minutos para pagar"
        texto="Tus sillas quedan apartadas solo para ti mientras completas el pago."
      />
      <TarjetaBeneficio
        icono={<Icono nombre="usuarios" tamano={18} />}
        tono="azul"
        titulo="Toda la familia, una compra"
        texto="Hasta 5 pasajeros, cada uno con su nombre, documento y silla."
      />
      <TarjetaBeneficio
        icono={<IconoInicio nombre="celular" tamano={18} />}
        tono="azul"
        titulo="Tu tiquete en el celular"
        texto="Lo recibes al instante con código QR. También puedes descargarlo en PDF."
      />
      <TarjetaBeneficio
        icono={<IconoInicio nombre="escudo" tamano={18} />}
        tono="azul"
        titulo="Pagos protegidos"
        texto="El pago lo valida una pasarela segura y te avisamos si quedó aprobado, rechazado o pendiente."
      />
    </div>
  )
}
