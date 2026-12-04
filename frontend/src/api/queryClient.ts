import { QueryClient } from '@tanstack/react-query'
import axios from 'axios'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // No reintentar errores del cliente (4xx): no se arreglan solos.
      retry: (intentos, error) => {
        const estado = axios.isAxiosError(error) ? error.response?.status : undefined
        if (estado && estado >= 400 && estado < 500) return false
        return intentos < 2
      },
    },
  },
})
