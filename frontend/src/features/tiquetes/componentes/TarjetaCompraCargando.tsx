export function TarjetaCompraCargando() {
  return (
    <div className="flex h-[92px] animate-pulse motion-reduce:animate-none items-center gap-5 rounded-tarjeta border border-borde bg-white px-5">
      <div className="size-[60px] rounded-[14px] bg-fondo" />
      <div className="flex-1 space-y-2">
        <div className="h-4 w-48 rounded bg-fondo" />
        <div className="h-3 w-64 rounded bg-fondo" />
      </div>
      <div className="h-10 w-28 rounded-campo bg-fondo" />
    </div>
  )
}
