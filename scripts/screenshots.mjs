// Capturas de revisión visual en varios viewports (herramienta de desarrollo).
// Uso: node scripts/screenshots.mjs <url> <directorio-salida> [prefijo] [--selector=CSS] [--viewports=a,b]
// Con --selector se guarda una captura por cada elemento que coincide.
// Si los navegadores de Playwright instalados no coinciden con la versión del
// paquete, indicar un Chromium local con la variable CHROMIUM_PATH.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')))
const [url, outDir, prefix = 'shot'] = args.filter((a) => !a.startsWith('--'))
if (!url || !outDir) {
  console.error('Uso: node scripts/screenshots.mjs <url> <directorio-salida> [prefijo] [--selector=CSS] [--viewports=desktop-1440x900,...]')
  process.exit(1)
}

const allViewports = [
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'desktop-1280x720', width: 1280, height: 720 },
  { name: 'mobile-360', width: 360, height: 780 },
]
const viewports = flags.viewports
  ? allViewports.filter((v) => flags.viewports.split(',').includes(v.name))
  : allViewports

mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  for (const vp of viewports) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(url, { waitUntil: 'networkidle' })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    const notes = `${overflow ? '  ⚠ desborde horizontal' : ''}${errors.length ? '  ⚠ errores: ' + errors.join(' | ') : ''}`
    if (flags.selector) {
      await page.locator(flags.selector).first().waitFor({ timeout: 15000 })
      const elements = await page.locator(flags.selector).all()
      for (const [i, el] of elements.entries()) {
        const file = join(outDir, `${prefix}-${vp.name}-${String(i + 1).padStart(2, '0')}.png`)
        await el.screenshot({ path: file })
        console.log(file)
      }
      console.log(`${vp.name}: ${elements.length} elementos${notes}`)
    } else {
      const file = join(outDir, `${prefix}-${vp.name}.png`)
      await page.screenshot({ path: file, fullPage: true })
      console.log(`${file}${notes}`)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
