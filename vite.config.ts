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
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: [
        'src/lib/session.ts',
        'src/lib/auth.tsx',
        'src/lib/parsing-workflow.ts',
        'src/lib/safe-errors.ts',
        'src/lib/safe-url.ts',
        'src/components/AccessibleDialog.tsx',
        'src/components/PlanCard.tsx',
        'src/api/plan.ts',
        'src/components/CreatorKpiPanel.tsx',
        'src/components/ParsingJobStatus.tsx',
        'src/components/CreatorContentPanel.tsx',
      ],
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,
      },
    },
  },
})
