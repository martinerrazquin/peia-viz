#!/usr/bin/env node
/**
 * Genera THIRD_PARTY_NOTICES.md a partir de lo que realmente se distribuye:
 * las dependencias de producción instaladas (directas y transitivas) y las
 * fuentes de KaTeX. Incluye los textos de licencia completos.
 *
 *   node scripts/third-party-notices.mjs          # reescribe el archivo
 *   node scripts/third-party-notices.mjs --check  # falla si está desactualizado
 *
 * El build copia el mismo archivo al sitio publicado (ver vite.config.ts).
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const output = join(root, 'THIRD_PARTY_NOTICES.md')

/** Dependencias de producción que no llegan al sitio, con el motivo. */
const NOT_DISTRIBUTED = {
  commander: 'la usa sólo la herramienta de línea de comandos de KaTeX; no se incluye en el sitio.',
}

/** Paquetes de producción instalados (nombre → directorio), sin el propio proyecto. */
function productionPackages() {
  const out = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: root, encoding: 'utf8' })
  const packages = new Map()
  for (const line of out.split('\n')) {
    const path = line.trim()
    if (!path || path === root) continue
    const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'))
    packages.set(pkg.name, { pkg, path })
  }
  return [...packages.values()].sort((a, b) => a.pkg.name.localeCompare(b.pkg.name))
}

function licenseText(path) {
  const file = readdirSync(path).find((f) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(f))
  if (!file) throw new Error(`Sin archivo de licencia en ${path}: revisar a mano antes de distribuir.`)
  return readFileSync(join(path, file), 'utf8').trim()
}

function copyrightLine(text) {
  return text.split('\n').find((l) => /copyright/i.test(l))?.trim() ?? '—'
}

/** Lee la tabla `name` de un TTF: copyright (0) y descripción de licencia (13). */
function fontNames(file) {
  const b = readFileSync(file)
  let offset = 0
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    const record = 12 + 16 * i
    if (b.toString('ascii', record, record + 4) === 'name') offset = b.readUInt32BE(record + 8)
  }
  const strings = offset + b.readUInt16BE(offset + 4)
  const names = {}
  for (let i = 0; i < b.readUInt16BE(offset + 2); i++) {
    const r = offset + 6 + 12 * i
    const platform = b.readUInt16BE(r)
    const id = b.readUInt16BE(r + 6)
    if (platform !== 3 || names[id] !== undefined) continue
    const raw = Buffer.from(b.subarray(strings + b.readUInt16BE(r + 10), strings + b.readUInt16BE(r + 10) + b.readUInt16BE(r + 8)))
    names[id] = raw.swap16().toString('utf16le')
  }
  return names
}

function katexFonts(katexPath) {
  const dir = join(katexPath, 'dist', 'fonts')
  const fonts = readdirSync(dir)
    .filter((f) => f.endsWith('.ttf'))
    .sort()
    .map((f) => ({ file: f, ...fontNames(join(dir, f)) }))
  for (const f of fonts) {
    if (!/SIL Open Font License, Version 1\.1/.test(f[13] ?? '')) {
      throw new Error(`La fuente ${f.file} no declara OFL 1.1: revisar a mano.`)
    }
  }
  const reserved = [...new Set(fonts.map((f) => /Reserved Font Name (\S+?)\./.exec(f[13])?.[1]).filter(Boolean))]
  const copyrights = [...new Set(fonts.flatMap((f) => (f[0] ?? '').split('\n')).filter(Boolean))]
  return { reserved, copyrights }
}

function render() {
  const all = productionPackages()
  const distributed = all.filter((p) => !(p.pkg.name in NOT_DISTRIBUTED))
  const excluded = all.filter((p) => p.pkg.name in NOT_DISTRIBUTED)
  const katex = all.find((p) => p.pkg.name === 'katex')
  const fonts = katex ? katexFonts(katex.path) : null
  const ofl = readFileSync(join(root, 'scripts', 'licenses', 'OFL-1.1.txt'), 'utf8').trim()

  const lines = [
    '# Avisos de terceros',
    '',
    'Software y recursos de terceros incluidos en el sitio publicado, con sus licencias.',
    'Archivo generado por `npm run notices` a partir de las dependencias de producción',
    'instaladas (directas y transitivas); no editar a mano. Las herramientas de desarrollo',
    '(Vite, TypeScript, Vitest, oxlint, Playwright, etc.) no se distribuyen y no se listan.',
    '',
    '## Resumen',
    '',
    '| Paquete | Versión | Licencia | Aviso de copyright |',
    '|---|---|---|---|',
    ...distributed.map(({ pkg, path }) => `| ${pkg.name} | ${pkg.version} | ${pkg.license} | ${copyrightLine(licenseText(path))} |`),
  ]
  if (fonts) {
    lines.push(
      `| Fuentes de KaTeX (katex/dist/fonts) | ${katex.pkg.version} | OFL-1.1 | ${fonts.copyrights.join('; ')} |`,
      '',
      '## Fuentes de KaTeX',
      '',
      'El paquete `katex` se distribuye con licencia MIT, pero sus fuentes (`dist/fonts`, copiadas',
      'al sitio para componer las fórmulas) tienen licencia SIL Open Font License 1.1, según los',
      'metadatos de cada archivo. Se distribuyen sin modificaciones.',
      '',
      ...fonts.copyrights.map((c) => `- ${c}`),
      `- Nombres de fuente reservados: ${fonts.reserved.join(', ')}.`,
      '',
      '```text',
      ofl,
      '```',
    )
  }
  if (excluded.length > 0) {
    lines.push('', '## Dependencias de producción no distribuidas', '')
    for (const { pkg } of excluded) lines.push(`- ${pkg.name} ${pkg.version} (${pkg.license}): ${NOT_DISTRIBUTED[pkg.name]}`)
  }
  lines.push('', '## Textos de licencia', '')
  for (const { pkg, path } of distributed) {
    lines.push(`### ${pkg.name} ${pkg.version} (${pkg.license})`, '', '```text', licenseText(path), '```', '')
  }
  return `${lines.join('\n').trimEnd()}\n`
}

const content = render()
if (process.argv.includes('--check')) {
  let current = ''
  try {
    current = readFileSync(output, 'utf8')
  } catch {
    // inexistente: desactualizado
  }
  if (current !== content) {
    console.error('THIRD_PARTY_NOTICES.md está desactualizado: ejecutá `npm run notices`.')
    process.exit(1)
  }
  console.log('THIRD_PARTY_NOTICES.md al día.')
} else {
  writeFileSync(output, content)
  console.log('THIRD_PARTY_NOTICES.md generado.')
}
