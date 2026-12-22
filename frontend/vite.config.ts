import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const { API_URL = 'http://localhost:8000', VERCEL_PROJECT_PRODUCTION_URL: address } = env
  // The API must see the address that the visitor used, or Django refuses the request.
  const api = { target: API_URL, changeOrigin: false }
  return {
    plugins: [react(), tailwindcss()],
    // For the link preview in index.html. Only the website online has a public address.
    define: { 'import.meta.env.SITE': JSON.stringify(address ? `https://${address}` : '') },
    // The website and the API share one address, as they do online.
    server: { proxy: { '/api': api, '/admin': api, '/static': api } },
    // The 3D world is one large file. It loads after the page, so its size is no reason to warn.
    build: { chunkSizeWarningLimit: 700 },
  }
})
