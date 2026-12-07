export type VarianteBoton = 'primario' | 'acento' | 'secundario' | 'peligro' | 'peligroBorde' | 'enlace'
export type TamanoBoton = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-campo font-bold whitespace-nowrap transition-[color,background-color,border-color,box-shadow,opacity] duration-200 focus-visible:shadow-[0_0_0_4px_rgb(29_78_216/0.18)] disabled:cursor-not-allowed select-none'

const variantes: Record<VarianteBoton, string> = {
  primario: 'bg-azul text-white hover:bg-[#1e40af] hover:shadow-md disabled:shadow-none disabled:bg-apagado disabled:text-gris',
  acento: 'bg-naranja text-oscuro hover:bg-[#ea6a0c] hover:shadow-md disabled:shadow-none disabled:bg-apagado disabled:text-gris',
  secundario:
    'border border-borde bg-white text-oscuro hover:bg-fondo disabled:text-gris-claro',
  peligro: 'bg-rojo text-white hover:bg-[#912018] hover:shadow-md disabled:shadow-none disabled:bg-apagado disabled:text-gris',
  peligroBorde: 'border border-[#fda29b] bg-white text-rojo hover:bg-rojo-claro disabled:text-gris-claro',
  enlace: 'text-azul hover:underline disabled:text-gris-claro',
}

const tamanos: Record<TamanoBoton, string> = {
  sm: 'h-10 px-4 text-sm',
  md: 'h-12 px-5 text-[15px]',
  lg: 'h-[52px] px-6 text-base',
}

export function clasesBoton(
  variante: VarianteBoton = 'primario',
  tamano: TamanoBoton = 'md',
  anchoCompleto = false,
  extra = '',
): string {
  const medida = variante === 'enlace' ? 'text-sm' : tamanos[tamano]
  return [base, variantes[variante], medida, anchoCompleto ? 'w-full' : '', extra].join(' ')
}
