export function Separador({ texto }: { texto: string }) {
  return (
    <div className="flex items-center gap-4 text-sm text-gris" role="separator">
      <span className="h-px flex-1 bg-borde" />
      {texto}
      <span className="h-px flex-1 bg-borde" />
    </div>
  )
}
