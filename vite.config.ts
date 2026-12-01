import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// BASE se define al publicar en GitHub Pages (p. ej. /pharma-dream-panel/); en local queda '/'.
export default defineConfig({
  base: process.env.BASE ?? '/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5174 },
  build: { chunkSizeWarningLimit: 900 },
})
