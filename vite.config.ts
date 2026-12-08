/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// El sitio se publica en GitHub Pages bajo la subruta del repositorio.
// https://vite.dev/guide/static-deploy
export default defineConfig({
  base: '/peia-viz/',
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
