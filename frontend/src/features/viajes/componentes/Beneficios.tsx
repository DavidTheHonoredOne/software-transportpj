import { TarjetaBeneficio } from './TarjetaBeneficio'

/** Reglas del negocio contadas al viajero: reserva de 10 min, 5 pasajeros y reembolso. */
export function Beneficios() {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      <TarjetaBeneficio
        icono="reloj"
        tono="azul"
        titulo="Sillas apartadas 10 min"
        texto="Mientras pagas, nadie más las toma."
      />
      <TarjetaBeneficio
        icono="usuarios"
        tono="azul"
        titulo="Hasta 5 pasajeros"
        texto="Compra para tu familia en una sola vez."
      />
      <TarjetaBeneficio
        icono="reembolso"
        tono="naranja"
        titulo="Cancela con reembolso"
        texto="90 % con más de 24 h, 50 % hasta 2 h antes."
      />
    </div>
  )
}
