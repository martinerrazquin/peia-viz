/**
 * Fórmulas con números de VIS-06: la actualización prior → posterior y el
 * tamaño muestral equivalente de la prior.
 */
import { type ConjugateModel, posteriorOf, priorSampleSize, type SampleSummary } from '../../core/bayes/conjugate'
import { distributionTex } from '../../core/bayes/describe'
import { formatInteger, formatNumber, texNumber } from '../../core/format/number'

const isInteger = (v: number) => Number.isInteger(v)

/**
 * Prior → posterior con la cuenta a la vista. Por ejemplo, para la Bernoulli:
 * Beta(2, 2) → Beta(2 + 7, 2 + 3) = Beta(9, 5). Sin observaciones, el
 * posterior es la prior.
 */
export function updateTex(model: ConjugateModel, data: SampleSummary): string {
  const prior = distributionTex(model.prior)
  if (data.n === 0) return `\\text{posterior} = \\text{prior} = ${prior}`
  const posterior = distributionTex(posteriorOf(model, data))
  switch (model.family) {
    case 'bernoulli': {
      const { a, b } = model.prior
      const k = data.sum
      const separator = isInteger(a) && isInteger(b) ? ',\\; ' : ';\\; '
      const sum = `\\operatorname{Beta}(${texNumber(a)} + ${texNumber(k)}${separator}${texNumber(b)} + ${texNumber(data.n - k)})`
      return `${prior} \\;\\longrightarrow\\; ${sum} = ${posterior}`
    }
    default:
      return `${prior} \\;\\longrightarrow\\; ${posterior}`
  }
}

/** Lectura del tamaño muestral equivalente de la prior, en texto plano. */
export function priorWeightText(model: ConjugateModel): string {
  const size = priorSampleSize(model)
  switch (model.family) {
    case 'bernoulli': {
      const { a, b } = model.prior
      const noun = (v: number, one: string, many: string) => `${formatNumber(v)} ${v === 1 ? one : many}`
      return `Vale como ${noun(size, 'observación previa', 'observaciones previas')}: ${noun(a, 'éxito', 'éxitos')} y ${noun(b, 'fracaso', 'fracasos')}.`
    }
    default:
      return `Vale como ${formatNumber(size)} observaciones previas.`
  }
}

/** Datos de la muestra en texto plano: «7 éxitos en 10 observaciones». */
export function dataText(family: ConjugateModel['family'], data: SampleSummary): string {
  const n = data.n
  if (n === 0) return 'Sin observaciones todavía.'
  switch (family) {
    case 'bernoulli':
      return `${formatInteger(data.sum)} ${data.sum === 1 ? 'éxito' : 'éxitos'} en ${formatInteger(n)} ${n === 1 ? 'observación' : 'observaciones'}`
    default:
      return `${formatInteger(n)} ${n === 1 ? 'observación' : 'observaciones'}`
  }
}
