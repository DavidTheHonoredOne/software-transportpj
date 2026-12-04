import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { config } from './config'
import { App } from './App'
import './index.css'

async function prepararMocks() {
  if (!config.usarMocks) return
  // Import dinámico: con VITE_USE_MOCKS=false el código de mocks no entra al bundle de la app.
  try {
    const { iniciarMocks } = await import('./mocks/browser')
    await iniciarMocks()
  } catch (error) {
    // La app igual arranca; las peticiones a /api fallarán hasta que MSW funcione.
    console.error(
      '[mocks] No se pudo iniciar MSW. Abre la app en http://localhost:5173 y revisa que exista public/mockServiceWorker.js.',
      error,
    )
  }
}

prepararMocks().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
