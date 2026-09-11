import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    open: false,
    // Dev: proxy the SPA's same-origin /api-v2 calls to the FastAPI backend so
    // there are no CORS issues and VITE_API_BASE can stay as the default path.
    proxy: {
      '/api-v2': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
