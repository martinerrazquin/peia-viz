/** Integración numérica por la regla de Simpson compuesta (sólo para tests). */
export function simpson(f: (x: number) => number, a: number, b: number, intervals = 20000): number {
  const m = intervals % 2 === 0 ? intervals : intervals + 1
  const h = (b - a) / m
  let s = f(a) + f(b)
  for (let i = 1; i < m; i++) s += (i % 2 === 0 ? 2 : 4) * f(a + i * h)
  return (s * h) / 3
}

export function sampleMean(xs: readonly number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length
}

export function sampleVariance(xs: readonly number[]): number {
  const m = sampleMean(xs)
  return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)
}

/** Simpson por tramos sobre los cortes dados (útil con picos estrechos y colas largas). */
export function simpsonPiecewise(f: (x: number) => number, cuts: readonly number[], intervals = 20000): number {
  let total = 0
  for (let i = 0; i + 1 < cuts.length; i++) total += simpson(f, cuts[i] as number, cuts[i + 1] as number, intervals)
  return total
}
