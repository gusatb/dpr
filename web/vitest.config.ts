import path from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    /** Playwright E2E lives in `e2e/` — run with `npm run test:e2e` */
    exclude: ['e2e/**', 'node_modules/**', 'dist/**', '**/*.d.ts', '**/*.d.tsx'],
  },
})
