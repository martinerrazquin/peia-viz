/**
 * Estadísticos puros sobre una muestra observada. Precisión completa; nunca
 * redondean. Lanzan RangeError si el tamaño no alcanza el mínimo.
 */

function requireSize(sample: readonly number[], min: number, name: string): void {
  if (sample.length < min) {
    throw new RangeError(`${name} requiere al menos ${min} observación(es); se recibieron ${sample.length}`)
  }
}

export function sum(sample: readonly number[]): number {
  let s = 0
  for (const x of sample) s += x
  return s
}

export function mean(sample: readonly number[]): number {
  requireSize(sample, 1, 'La media')
  return sum(sample) / sample.length
}

/** Mediana; con n par, promedio de los dos valores centrales ordenados. */
export function median(sample: readonly number[]): number {
  requireSize(sample, 1, 'La mediana')
  const sorted = Float64Array.from(sample).sort()
  const n = sorted.length
  const mid = n >> 1
  return n % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2
}

/** Suma de cuadrados centrada Σ(xᵢ − x̄)², en dos pasadas (nunca negativa). */
export function centeredSumOfSquares(sample: readonly number[]): number {
  const m = mean(sample)
  let ss = 0
  for (const x of sample) {
    const d = x - m
    ss += d * d
  }
  return ss
}

/** s² = Σ(xᵢ − x̄)² / (n − 1). */
export function varianceCorrected(sample: readonly number[]): number {
  requireSize(sample, 2, 'La varianza corregida')
  return centeredSumOfSquares(sample) / (sample.length - 1)
}

/** σ̂² = Σ(xᵢ − x̄)² / n (MV con μ desconocida; se exige n ≥ 2). */
export function varianceMle(sample: readonly number[]): number {
  requireSize(sample, 2, 'La varianza MV')
  return centeredSumOfSquares(sample) / sample.length
}

export function maximum(sample: readonly number[]): number {
  requireSize(sample, 1, 'El máximo')
  let m = -Infinity
  for (const x of sample) if (x > m) m = x
  return m
}

/** ((n + 1)/n)·max(xᵢ). */
export function maximumCorrected(sample: readonly number[]): number {
  const n = sample.length
  return ((n + 1) / n) * maximum(sample)
}

/** 2·x̄. */
export function twiceMean(sample: readonly number[]): number {
  return 2 * mean(sample)
}

/** λ̂ = 1/x̄ = n / Σxᵢ (MV de la tasa exponencial). Con Σxᵢ = 0 no hay estimación finita. */
export function reciprocalMean(sample: readonly number[]): number {
  requireSize(sample, 1, 'La inversa de la media')
  return sample.length / positiveSum(sample)
}

/** λ̃ = (n − 1) / Σxᵢ (insesgado para λ con n ≥ 2). */
export function reciprocalMeanCorrected(sample: readonly number[]): number {
  requireSize(sample, 2, 'La inversa de la media corregida')
  return (sample.length - 1) / positiveSum(sample)
}

function positiveSum(sample: readonly number[]): number {
  const total = sum(sample)
  if (!(total > 0)) throw new RangeError('El estimador requiere Σxᵢ > 0')
  return total
}
