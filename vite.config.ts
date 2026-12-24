import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/pianolesson/' : '/',
  plugins: [react()],
  optimizeDeps: {
    exclude: ['chibi-runtime'],
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'esnext',
  },
}))
