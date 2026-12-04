import { Logo } from '@/components/Logo'

const pasos = [
  { titulo: 'Busca tu ruta', texto: 'Origen, destino y fecha.' },
  { titulo: 'Elige tus sillas', texto: 'Hasta 5 pasajeros por compra.' },
  { titulo: 'Paga en línea', texto: 'Tarjeta o PSE, y recibes tu tiquete.' },
]

/** Columna azul de "Crear cuenta" con los 3 pasos. */
export function PanelRegistro() {
  return (
    <aside className="hidden bg-azul px-[50px] pt-12 pb-16 lg:block">
      <Logo tono="claro" />
      <h1 className="mt-12 text-[40px] leading-[1.15] font-extrabold tracking-tight text-white">
        Crea tu cuenta y viaja en 3 pasos
      </h1>
      <ol className="mt-12">
        {pasos.map((paso, i) => {
          const ultimo = i === pasos.length - 1
          return (
            <li key={paso.titulo} className="relative flex gap-3 pb-6">
              {!ultimo && <span className="absolute top-9 left-[17px] h-[calc(100%-36px)] w-0.5 bg-white/40" aria-hidden="true" />}
              <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold ${
                  ultimo ? 'bg-naranja text-oscuro' : 'bg-white text-azul'
                }`}
              >
                {i + 1}
              </span>
              <div>
                <p className="text-lg font-bold text-white">{paso.titulo}</p>
                <p className="text-[15px] text-white/80">{paso.texto}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
