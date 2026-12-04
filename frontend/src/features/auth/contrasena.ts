/** Requisitos de la contraseña (deben coincidir con docs/api.md › registro). */
export const requisitosContrasena = [
  { id: 'largo', texto: '8 caracteres', cumple: (c: string) => c.length >= 8 },
  { id: 'mayuscula', texto: 'Una mayúscula', cumple: (c: string) => /[A-Z]/.test(c) },
  { id: 'numero', texto: 'Un número', cumple: (c: string) => /\d/.test(c) },
] as const

export const contrasenaCumple = (c: string) => requisitosContrasena.every((r) => r.cumple(c))

const niveles = ['', 'Contraseña débil', 'Contraseña regular', 'Contraseña buena', 'Contraseña fuerte'] as const

/** Fuerza de 0 a 4: los 3 requisitos + (símbolo o 12 caracteres o más). */
export function fuerzaContrasena(c: string): { nivel: 0 | 1 | 2 | 3 | 4; texto: string } {
  if (!c) return { nivel: 0, texto: '' }
  const extra = /[^A-Za-z0-9]/.test(c) || c.length >= 12
  const puntos = requisitosContrasena.filter((r) => r.cumple(c)).length + (extra ? 1 : 0)
  const nivel = Math.max(1, puntos) as 1 | 2 | 3 | 4
  return { nivel, texto: niveles[nivel] }
}
