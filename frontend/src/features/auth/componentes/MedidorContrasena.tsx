import { fuerzaContrasena } from '../contrasena'

const colores = ['', 'bg-rojo', 'bg-naranja', 'bg-[#17b26a]', 'bg-verde']
const textos = ['', 'text-rojo', 'text-[#b93815]', 'text-verde', 'text-verde']

/** Cuatro barras + "Contraseña buena". */
export function MedidorContrasena({ contrasena }: { contrasena: string }) {
  const { nivel, texto } = fuerzaContrasena(contrasena)
  return (
    <div className="mt-3" aria-live="polite">
      <div className="flex gap-1.5">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= nivel ? colores[nivel] : 'bg-borde'}`} />
        ))}
      </div>
      {texto && <p className={`mt-2 text-[13px] font-bold ${textos[nivel]}`}>{texto}</p>}
    </div>
  )
}
