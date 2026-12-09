/**
 * Formateo numérico para mostrar en pantalla (convención es-AR: coma decimal,
 * punto de miles). Sólo afecta la presentación: los cálculos usan siempre la
 * precisión completa de `number`.
 */

const LOCALE = 'es-AR'

/** Por debajo de este valor absoluto (y distinto de 0) se usa notación científica. */
const SCIENTIFIC_BELOW = 1e-3
/** Por encima de este valor absoluto se usa notación científica. */
const SCIENTIFIC_ABOVE = 1e9

const formatterCache = new Map<string, Intl.NumberFormat>()

/** Signo menos tipográfico (U+2212) en lugar del guion. */
function typographicMinus(s: string): string {
  return s.replace(/^-/, '−')
}

function formatter(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(options)
  let f = formatterCache.get(key)
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, options)
    formatterCache.set(key, f)
  }
  return f
}

export interface FormatOptions {
  /** Cifras significativas mostradas (por defecto 4). Nunca se redondea la parte entera. */
  significant?: number
}

/** Decimales necesarios para mostrar `significant` cifras significativas de `x`. */
function fractionDigitsFor(x: number, significant: number): number {
  const magnitude = Math.floor(Math.log10(Math.abs(x)))
  return Math.max(0, significant - 1 - magnitude)
}

interface ScientificParts {
  mantissa: string
  exponent: number
}

function scientificParts(x: number, significant: number): ScientificParts {
  const exponent = Math.floor(Math.log10(Math.abs(x)))
  let mantissaValue = x / 10 ** exponent
  let exp = exponent
  // Corregir casos de borde por redondeo (p. ej. 9,9996 → 10,00).
  const rounded = Number(mantissaValue.toFixed(significant - 1))
  if (Math.abs(rounded) >= 10) {
    mantissaValue /= 10
    exp += 1
  }
  const mantissa = formatter({ maximumFractionDigits: significant - 1 }).format(mantissaValue)
  return { mantissa, exponent: exp }
}

function needsScientific(x: number): boolean {
  const a = Math.abs(x)
  return a !== 0 && (a < SCIENTIFIC_BELOW || a >= SCIENTIFIC_ABOVE)
}

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
}

function superscript(n: number): string {
  return String(n)
    .split('')
    .map((c) => SUPERSCRIPT[c] ?? c)
    .join('')
}

/**
 * Número real como texto plano. Los valores muy pequeños se muestran en
 * notación científica: un valor positivo nunca se muestra como «0».
 */
export function formatNumber(x: number, options: FormatOptions = {}): string {
  const significant = options.significant ?? 4
  if (Number.isNaN(x)) return '—'
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞'
  if (x === 0) return '0'
  if (needsScientific(x)) {
    const { mantissa, exponent } = scientificParts(x, significant)
    return typographicMinus(`${mantissa} × 10${superscript(exponent)}`)
  }
  return typographicMinus(formatter({ maximumFractionDigits: fractionDigitsFor(x, significant) }).format(x))
}

/** Entero con separador de miles (p. ej. contador de muestras). */
export function formatInteger(n: number): string {
  return formatter({ maximumFractionDigits: 0, useGrouping: 'always' }).format(n)
}

/**
 * Número listo para insertar en una expresión LaTeX/KaTeX. La coma decimal se
 * envuelve en llaves para que KaTeX no agregue espacio tras ella.
 */
export function texNumber(x: number, options: FormatOptions = {}): string {
  const significant = options.significant ?? 4
  if (Number.isNaN(x)) return '\\text{—}'
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty'
  if (x === 0) return '0'
  if (needsScientific(x)) {
    const { mantissa, exponent } = scientificParts(x, significant)
    return `${escapeTexNumber(mantissa)} \\times 10^{${exponent}}`
  }
  // En TeX el signo menos lo compone KaTeX a partir de «-».
  return escapeTexNumber(formatNumber(x, options).replace('−', '-'))
}

function escapeTexNumber(s: string): string {
  return s.replace(/\./g, '{.}').replace(/,/g, '{,}')
}

/**
 * Proporción como porcentaje es-AR con espacio fino duro antes de «%»
 * (p. ej. 0,942 → «94,2 %»), con hasta `fractionDigits` decimales y sin ceros
 * finales. Nunca muestra «100 %» ni «0 %» si la proporción no es exactamente 1 o 0.
 */
export function formatPercent(x: number, fractionDigits = 1): string {
  if (Number.isNaN(x)) return '—'
  const step = 10 ** -fractionDigits
  let percent = x * 100
  if (x > 0 && x < 1) percent = Math.min(Math.max(percent, step), 100 - step)
  const text = formatter({ maximumFractionDigits: fractionDigits }).format(percent)
  return `${typographicMinus(text)}\u00a0%`
}
