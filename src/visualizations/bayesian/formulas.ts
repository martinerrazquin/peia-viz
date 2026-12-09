/**
 * Fórmulas con números de VIS-06: la actualización prior → posterior, el
 * tamaño muestral equivalente de la prior y los datos de la muestra.
 */
import { type ConjugateModel, posteriorOf, priorSampleSize, type SampleSummary } from '../../core/bayes/conjugate'
import { distributionTex } from '../../core/bayes/describe'
import { formatInteger, formatNumber, formatPercent, texNumber } from '../../core/format/number'

/** Separador de parámetros en TeX: coma entre enteros, punto y coma si alguno tiene decimales. */
function separator(values: readonly number[]): string {
  return values.some((v) => formatNumber(v).includes(',')) ? ';\\; ' : ',\\; '
}

/**
 * Prior → posterior con la cuenta a la vista:
 * - Bernoulli: Beta(2, 2) → Beta(2 + 7, 2 + 3) = Beta(9, 5);
 * - Exponencial: Gamma(2, 2) → Gamma(2 + 5, 2 + 4,13) = Gamma(7; 6,13);
 * - Normal: N(0, 1²) → N(0,857; 0,535²) (la cuenta va aparte, en `detailTex`).
 * Sin observaciones, el posterior es la prior.
 */
export function updateTex(model: ConjugateModel, data: SampleSummary): string {
  const prior = distributionTex(model.prior)
  if (data.n === 0) return `\\text{posterior} = \\text{prior} = ${prior}`
  const posterior = distributionTex(posteriorOf(model, data))
  switch (model.family) {
    case 'bernoulli': {
      const { a, b } = model.prior
      const k = data.sum
      const sum = `\\operatorname{Beta}(${texNumber(a)} + ${texNumber(k)}${separator([a, b])}${texNumber(b)} + ${texNumber(data.n - k)})`
      return `${prior} \\;\\longrightarrow\\; ${sum} = ${posterior}`
    }
    case 'exponential': {
      const { shape, rate } = model.prior
      const sum = `\\operatorname{Gamma}(${texNumber(shape)} + ${texNumber(data.n)}${separator([shape, rate, data.sum])}${texNumber(rate)} + ${texNumber(data.sum)})`
      return `${prior} \\;\\longrightarrow\\; ${sum} = ${posterior}`
    }
    case 'normal':
      return `${prior} \\;\\longrightarrow\\; ${posterior}`
  }
}

/**
 * Cuenta del modelo Normal: la precisión del posterior es la suma de las
 * precisiones, y su media es el promedio de m₀ y x̄ ponderado por ellas.
 */
export function detailTex(model: ConjugateModel, data: SampleSummary): string | null {
  if (model.family !== 'normal' || data.n === 0) return null
  const { mean: m0, sd: s0 } = model.prior
  const sigma = model.sigma
  const xbar = data.sum / data.n
  const priorPrecision = 1 / (s0 * s0)
  const dataPrecision = data.n / (sigma * sigma)
  const precision = priorPrecision + dataPrecision
  const posteriorMean = (m0 * priorPrecision + xbar * dataPrecision) / precision
  const n = texNumber(data.n)
  return (
    `\\frac{1}{s_n^2} = \\frac{1}{${texNumber(s0)}^2} + \\frac{${n}}{${texNumber(sigma)}^2} = ${texNumber(precision)}` +
    `\\qquad m_n = \\frac{${texNumber(m0)}/${texNumber(s0)}^2 + ${n} \\cdot ${texNumber(xbar)}/${texNumber(sigma)}^2}{${texNumber(precision)}} = ${texNumber(posteriorMean)}`
  )
}

/** Lectura del tamaño muestral equivalente de la prior, en texto plano. */
export function priorWeightText(model: ConjugateModel): string {
  const size = priorSampleSize(model)
  const count = (v: number, one: string, many: string) => `${formatNumber(v)} ${v === 1 ? one : many}`
  switch (model.family) {
    case 'bernoulli':
      return `Vale como ${count(size, 'observación previa', 'observaciones previas')}: ${count(model.prior.a, 'éxito', 'éxitos')} y ${count(model.prior.b, 'fracaso', 'fracasos')}.`
    case 'normal':
      return `Vale como σ²/s₀² = ${count(size, 'observación previa', 'observaciones previas')} con media ${formatNumber(model.prior.mean)}.`
    case 'exponential':
      return `Vale como ${count(size, 'observación previa', 'observaciones previas')} que suman ${formatNumber(model.prior.rate)}.`
  }
}

/** Datos de la muestra en texto plano: «7 éxitos en 10 observaciones», «10 observaciones, x̄ = 1,2». */
export function dataText(family: ConjugateModel['family'], data: SampleSummary): string {
  const n = data.n
  if (n === 0) return 'Sin observaciones todavía.'
  const observations = `${formatInteger(n)} ${n === 1 ? 'observación' : 'observaciones'}`
  switch (family) {
    case 'bernoulli':
      return `${formatInteger(data.sum)} ${data.sum === 1 ? 'éxito' : 'éxitos'} en ${observations}`
    case 'normal':
      return `${observations}, x̄ = ${formatNumber(data.sum / n)}`
    case 'exponential':
      return `${observations}, Σx = ${formatNumber(data.sum)}`
  }
}

/** Nivel como TeX: «95\,\%». */
export function levelTex(level: number): string {
  return formatPercent(level).replace(' ', '\\,').replace('%', '\\%')
}

/**
 * Intervalo de credibilidad de una muestra del modo repetición, con su
 * posterior: Beta(2 + 3, 2 + 7) = Beta(5, 9) ⇒ IC 95 % = [0,13; 0,62].
 * Sin muestra, la forma general.
 */
export function credibleTex(
  model: ConjugateModel,
  data: SampleSummary | null,
  interval: { lower: number; upper: number } | null,
  level: number,
): string {
  const label = `\\text{IC}_{${levelTex(level)}}`
  if (!data || !interval) return `\\text{posterior} \\;\\propto\\; \\text{prior} \\times \\text{verosimilitud} \\;\\Rightarrow\\; ${label}`
  const update = updateTex(model, data).replace(/^.*\\longrightarrow\\; /, '')
  return `${update} \\;\\Rightarrow\\; ${label} = [${texNumber(interval.lower)};\\ ${texNumber(interval.upper)}]`
}
