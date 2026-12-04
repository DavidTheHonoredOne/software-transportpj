import { Icono, type NombreIcono } from '@/components/Icono'

interface TarjetaBeneficioProps {
  icono: NombreIcono
  titulo: string
  texto: string
  tono: 'azul' | 'naranja'
}

export function TarjetaBeneficio({ icono, titulo, texto, tono }: TarjetaBeneficioProps) {
  const estilos = tono === 'azul' ? 'bg-azul-claro text-azul' : 'bg-naranja-claro text-[#c4320a]'
  return (
    <div className={`flex gap-4 rounded-tarjeta px-6 py-6 ${estilos}`}>
      <Icono nombre={icono} tamano={24} className="mt-0.5 shrink-0" />
      <div>
        <p className="text-base font-bold text-oscuro">{titulo}</p>
        <p className="mt-1 text-sm text-gris">{texto}</p>
      </div>
    </div>
  )
}
