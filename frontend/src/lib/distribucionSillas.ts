/** Una fila del bus: dos sillas a la izquierda del pasillo y dos a la derecha (null = hueco). */
export interface FilaSillas {
  izquierda: (number | null)[]
  derecha: (number | null)[]
}

/**
 * Distribución 2 + 2 del bus. Si la capacidad es impar, la silla 1 va sola en la primera fila,
 * a la derecha (junto a la puerta), y el resto sigue en filas 2 + 2: 2–3 | 4–5, 6–7 | 8–9…
 * La numeración no cambia; solo la posición en el dibujo.
 */
export function distribuirSillas(capacidad: number): FilaSillas[] {
  const filas: FilaSillas[] = []
  let primera = 1
  if (capacidad % 2 === 1) {
    filas.push({ izquierda: [null, null], derecha: [null, 1] })
    primera = 2
  }
  for (let n = primera; n <= capacidad; n += 4) {
    const silla = (k: number) => (n + k <= capacidad ? n + k : null)
    filas.push({ izquierda: [silla(0), silla(1)], derecha: [silla(2), silla(3)] })
  }
  return filas
}
