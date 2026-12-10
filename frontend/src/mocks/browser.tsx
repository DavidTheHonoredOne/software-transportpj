import { createRoot } from 'react-dom/client'
import { setupWorker } from 'msw/browser'
import { handlers } from './handlers'
import { reiniciarDb } from './db'
import { BarraMocks } from './BarraMocks'
import { CorreoSimulado } from './CorreoSimulado'

export async function iniciarMocks() {
  const worker = setupWorker(...handlers)
  await worker.start({
    quiet: true,
    // Solo avisar de peticiones a la API sin mock; ignorar fuentes, imágenes, etc.
    onUnhandledFrame({ frame, defaults }) {
      if (frame.protocol !== 'http') return
      const { request } = frame.data as { request: Request }
      if (new URL(request.url).pathname.startsWith('/api')) defaults.warn()
    },
  })

  const contenedor = document.createElement('div')
  document.body.appendChild(contenedor)
  createRoot(contenedor).render(
    <>
      <BarraMocks
        onReiniciar={() => {
          reiniciarDb()
          window.location.reload()
        }}
      />
      <CorreoSimulado />
    </>,
  )
}
