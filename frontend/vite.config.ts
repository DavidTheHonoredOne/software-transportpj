import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '')

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      // Con VITE_USE_MOCKS=false las peticiones a /api se reenvían al backend real.
      // (Con mocks, MSW las responde en el navegador y nunca llegan aquí.)
      proxy: {
        '/api': { target: env.BACKEND_URL || 'http://localhost:8000', changeOrigin: true },
      },
    },
  }
})
