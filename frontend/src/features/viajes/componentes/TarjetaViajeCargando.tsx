export function TarjetaViajeCargando() {
  return (
    <div className="flex h-[100px] animate-pulse motion-reduce:animate-none items-center gap-6 rounded-tarjeta border border-borde bg-white px-6">
      <div className="h-7 w-28 rounded-md bg-fondo" />
      <div className="h-1 flex-1 rounded bg-fondo" />
      <div className="h-7 w-28 rounded-md bg-fondo" />
      <div className="h-12 w-32 rounded-campo bg-fondo" />
    </div>
  )
}
