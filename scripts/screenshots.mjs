// Capturas de revisión visual en varios viewports (herramienta de desarrollo).
// Uso: node scripts/screenshots.mjs <url> <directorio-salida> [prefijo]
// Si los navegadores de Playwright instalados no coinciden con la versión del
// paquete, indicar un Chromium local con la variable CHROMIUM_PATH.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const [url, outDir, prefix = 'shot'] = process.argv.slice(2)
if (!url || !outDir) {
  console.error('Uso: node scripts/screenshots.mjs <url> <directorio-salida> [prefijo]')
  process.exit(1)
}

const viewports = [
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'desktop-1280x720', width: 1280, height: 720 },
  { name: 'mobile-360', width: 360, height: 780 },
]

mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  for (const vp of viewports) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(url, { waitUntil: 'networkidle' })
    const file = join(outDir, `${prefix}-${vp.name}.png`)
    await page.screenshot({ path: file, fullPage: true })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    console.log(`${file}${overflow ? '  ⚠ desborde horizontal' : ''}${errors.length ? '  ⚠ errores: ' + errors.join(' | ') : ''}`)
    await page.close()
  }
} finally {
  await browser.close()
}
