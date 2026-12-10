import { requisitosContrasena } from '../contrasena'

/** Pastillas "✓ 8 caracteres ✓ Una mayúscula Un número" que se marcan al escribir. */
export function RequisitosContrasena({ contrasena }: { contrasena: string }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Requisitos de la contraseña">
      {requisitosContrasena.map((r) => {
        const ok = r.cumple(contrasena)
        return (
          <li
            key={r.id}
            className={`rounded-full px-2.5 py-1 text-xs font-bold ${ok ? 'bg-verde-claro text-verde' : 'bg-[#f2f4f7] text-gris'}`}
          >
            {ok && <span aria-hidden="true">✓ </span>}
            {r.texto}
            <span className="sr-only">{ok ? ' (cumplido)' : ' (pendiente)'}</span>
          </li>
        )
      })}
    </ul>
  )
}
