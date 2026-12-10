import { Contenedor } from '@/components/Contenedor'

/** Marcador temporal mientras se construye cada módulo. */
export function PaginaPendiente({ titulo }: { titulo: string }) {
  return (
    <Contenedor className="py-12">
      <h1 className="text-[34px] font-bold">{titulo}</h1>
      <p className="mt-2 text-gris">Esta pantalla se construye en el siguiente módulo.</p>
    </Contenedor>
  )
}
