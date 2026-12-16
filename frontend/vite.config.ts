import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Fixed port: the backend's CORS allow-list expects http://localhost:5190.
  server: { port: 5190, strictPort: true },
  build: {
    // mapbox-gl is large; the planner page is lazy-loaded so only /plan pays for it.
    chunkSizeWarningLimit: 1700,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test-setup.ts',
    // Cold jsdom start-up can be slow on a busy machine; the default 5 s made first tests flaky.
    testTimeout: 20_000,
  },
})
