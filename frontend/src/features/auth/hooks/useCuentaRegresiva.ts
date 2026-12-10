import { useEffect, useState } from 'react'

/** Cuenta de `segundos` a 0, un segundo a la vez. Para reiniciarla, cambia la `key` del componente. */
export function useCuentaRegresiva(segundos: number) {
  const [restantes, setRestantes] = useState(segundos)

  useEffect(() => {
    const id = window.setInterval(() => {
      setRestantes((r) => {
        if (r <= 1) window.clearInterval(id)
        return Math.max(0, r - 1)
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  return restantes
}
