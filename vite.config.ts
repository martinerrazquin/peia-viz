/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Copia THIRD_PARTY_NOTICES.md al sitio compilado como texto plano: las
 * licencias de terceros viajan también con la distribución, no sólo con el
 * repositorio.
 */
function thirdPartyNotices(): Plugin {
  const read = () => readFileSync(new URL('./THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8')
  return {
    name: 'peia-third-party-notices',
    // En desarrollo se sirve en la misma ruta que en el sitio compilado.
    configureServer(server) {
      server.middlewares.use(`${server.config.base}THIRD_PARTY_NOTICES.txt`, (_req, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end(read())
      })
    },
    generateBundle() {
      // BOM UTF-8: los navegadores muestran bien los acentos aunque el servidor no declare charset.
      this.emitFile({ type: 'asset', fileName: 'THIRD_PARTY_NOTICES.txt', source: `\uFEFF${read()}` })
    },
  }
}

// El sitio se publica en GitHub Pages bajo la subruta del repositorio.
// https://vite.dev/guide/static-deploy
export default defineConfig({
  base: '/peia-viz/',
  plugins: [react(), thirdPartyNotices()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
})
