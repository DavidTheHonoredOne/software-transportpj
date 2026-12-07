import { PreguntaFrecuente } from './PreguntaFrecuente'
import { TituloSeccion } from './TituloSeccion'

const preguntas = [
  {
    pregunta: '¿Necesito una cuenta para comprar?',
    respuesta:
      'Puedes buscar viajes sin cuenta. Para comprar o cancelar sí necesitas ingresar; registrarte es gratis y puedes hacerlo con Google.',
  },
  {
    pregunta: '¿Qué pasa si no pago en 10 minutos?',
    respuesta:
      'Tus sillas quedan apartadas 10 minutos mientras pagas. Si el tiempo se acaba o el pago no se confirma, las liberamos y vuelves al mapa para elegir de nuevo.',
  },
  {
    pregunta: '¿Cómo cancelo y cuánto me devuelven?',
    respuesta:
      'Entra a tus tiquetes y elige la compra. Recibes el 90 % si faltan más de 24 h para la salida, el 50 % entre 24 h y 2 h, y nada con menos de 2 h. Antes de confirmar ves el valor exacto.',
  },
  {
    pregunta: '¿Qué necesito para abordar?',
    respuesta: 'El código QR de tu tiquete, en el celular o impreso, y tu documento de identidad.',
  },
  {
    pregunta: '¿Puedo comprar para otras personas?',
    respuesta: 'Sí. En una sola compra van hasta 5 pasajeros; por cada uno escribes nombre, documento y silla.',
  },
]

/** Preguntas frecuentes desplegables. La primera arranca abierta, como en el mockup. */
export function PreguntasFrecuentes() {
  return (
    <section
      id="preguntas-frecuentes"
      aria-labelledby="titulo-preguntas"
      className="grid scroll-mt-24 gap-8 lg:grid-cols-[1fr_1.7fr]"
    >
      <div>
        <TituloSeccion id="titulo-preguntas" antetitulo="Preguntas frecuentes" titulo="Antes de viajar" />
        <p className="mt-3 text-[15px] text-gris">
          Lo que más nos preguntan los viajeros. ¿Algo más?{' '}
          <a href="mailto:soporte@kamino.com.co" className="font-semibold text-azul hover:underline">
            Escríbenos
          </a>
          .
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {preguntas.map((p, i) => (
          <PreguntaFrecuente key={p.pregunta} {...p} abiertaInicial={i === 0} />
        ))}
      </ul>
    </section>
  )
}
