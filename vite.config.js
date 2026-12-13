import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// No GitHub Pages o app fica em /nome-do-repositorio/ (definido pelo workflow).
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: { port: 5173, strictPort: true },
})
