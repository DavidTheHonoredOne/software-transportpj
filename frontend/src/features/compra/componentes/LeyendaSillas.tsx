export function LeyendaSillas() {
  const items = [
    { texto: 'Libre', clase: 'border border-[#98a2b3] bg-white' },
    { texto: 'Tuya', clase: 'bg-azul' },
    { texto: 'Ocupada', clase: 'bg-[#d0d5dd]' },
  ]
  return (
    <ul className="mt-4 flex justify-between px-1 text-sm text-gris">
      {items.map((i) => (
        <li key={i.texto} className="flex items-center gap-2">
          <span className={`size-3.5 rounded-[4px] ${i.clase}`} aria-hidden="true" />
          {i.texto}
        </li>
      ))}
    </ul>
  )
}
