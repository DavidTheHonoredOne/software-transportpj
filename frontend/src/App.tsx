import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { queryClient } from '@/api/queryClient'
import { config } from '@/config'
import { router } from '@/routes/router'

export function App() {
  const contenido = (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  // Sin Client ID el botón de Google usa el ingreso simulado (ver features/auth).
  return config.googleClientId ? (
    <GoogleOAuthProvider clientId={config.googleClientId}>{contenido}</GoogleOAuthProvider>
  ) : (
    contenido
  )
}
