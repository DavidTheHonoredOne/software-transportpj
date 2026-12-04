const pesos = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })

/** "$ 35.000" */
export function formatearPrecio(valor: number): string {
  return `$ ${pesos.format(valor)}`
}

/** "09" */
export function formatearSilla(numero: number): string {
  return String(numero).padStart(2, '0')
}

/** "CC •••• 4821" */
export function enmascararDocumento(documento: string, tipo = 'CC'): string {
  return `${tipo} •••• ${documento.slice(-4)}`
}

/** "SV" a partir de nombres y apellidos */
export function iniciales(nombres: string, apellidos = ''): string {
  return `${nombres.trim().charAt(0)}${apellidos.trim().charAt(0)}`.toUpperCase()
}
