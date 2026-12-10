import { Icono } from '@/components/Icono'
import { TituloSeccion } from './TituloSeccion'

const pasos = [
  {
    titulo: 'Busca tu ruta',
    texto: 'Elige origen, destino y fecha. Verás los horarios y cuántas sillas quedan.',
  },
  {
    titulo: 'Escoge tu silla',
    texto: 'Ventana o pasillo, tú decides. Te la guardamos 10 minutos mientras pagas.',
  },
  {
    titulo: 'Paga en línea',
    texto: 'Con tarjeta o PSE. Hasta 5 pasajeros en la misma compra.',
  },
  {
    titulo: 'Aborda con tu QR',
    texto: 'Muestra el código en tu celular. Sin filas en taquilla ni papeles.',
  },
]

/** "Tu viaje en 4 paradas": pasos unidos por una línea punteada. */
export function PasosViaje() {
  return (
    <section id="como-funciona" aria-labelledby="titulo-pasos" className="scroll-mt-24">
      <TituloSeccion id="titulo-pasos" antetitulo="Cómo funciona" titulo="Tu viaje en 4 paradas" />
      <ol className="relative mt-7 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
        {/*
          Línea punteada del centro del círculo 1 al centro del círculo 4 (solo en 4 columnas).
          Los círculos miden 40 px: su centro está a 20 px del borde de cada columna, y la columna 4
          empieza al 75 % del ancho, así que la línea va de 20 px a 75 % + 20 px.
        */}
        <span
          className="absolute top-[19px] left-5 hidden w-3/4 border-t-2 border-dashed border-azul lg:block"
          aria-hidden="true"
        />
        {pasos.map((p, i) => {
          const ultimo = i === pasos.length - 1
          return (
            <li key={p.titulo} className="lg:pr-6">
              <span
                className={`relative flex size-10 shrink-0 items-center justify-center rounded-full border-2 text-[15px] font-bold ${
                  ultimo ? 'border-naranja bg-naranja text-white' : 'border-azul bg-white text-azul'
                }`}
                aria-hidden="true"
              >
                {ultimo ? <Icono nombre="check" tamano={18} strokeWidth={3} /> : i + 1}
              </span>
              <p className="mt-4 text-base font-bold text-oscuro">
                <span className="sr-only">Paso {i + 1}: </span>
                {p.titulo}
              </p>
              <p className="mt-1.5 text-sm text-gris">{p.texto}</p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
