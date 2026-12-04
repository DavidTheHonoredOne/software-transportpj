export function clasesCampo(conError = false, extra = ''): string {
  return [
    'block h-[50px] w-full rounded-campo border bg-white px-4 text-[15px] text-oscuro',
    'placeholder:text-gris-claro transition-shadow',
    'focus:outline-none focus:ring-4',
    'disabled:bg-fondo disabled:text-gris',
    conError
      ? 'border-[#f04438] focus:border-rojo focus:ring-rojo-claro'
      : 'border-borde focus:border-azul focus:ring-azul-claro',
    extra,
  ].join(' ')
}
