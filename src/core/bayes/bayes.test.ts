import { describe, expect, it } from 'vitest'
import { createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { contains } from '../intervals/coverage'
import { distributionTex, distributionText } from './describe'
import {
  betaCdf,
  betaPdf,
  betaQuantile,
  gammaCdf,
  gammaPdf,
  gammaQuantile,
  gammaUpperTail,
} from '../statistics/betaGamma'
import { binomialPmf } from '../statistics/densities'
import { logFactorial } from '../statistics/special'
import { standardNormalQuantile } from '../statistics/normalDistribution'
import { gaussLegendre01 } from '../statistics/quadrature'
import {
  addObservation,
  type ConjugateModel,
  EMPTY_SUMMARY,
  maximumLikelihood,
  normalizedLikelihood,
  posteriorOf,
  prepareCredible,
  priorSampleSize,
  summarize,
} from './conjugate'
import {
  betaDistribution,
  densityAt,
  equalTailInterval,
  gammaDistribution,
  meanOf,
  modeOf,
  normalDistribution,
  type ParameterDistribution,
  quantileOf,
  sdOf,
  unboundedEdges,
} from './distribution'

const PROBS = [0.001, 0.025, 0.1, 0.5, 0.9, 0.975, 0.999]

/** ∫ g(x) f(x) dx en [lo, hi] por Gauss–Legendre compuesta (20 tramos de 32 nodos). */
function integrate(f: (x: number) => number, lo: number, hi: number): number {
  const { nodes, weights } = gaussLegendre01(32)
  const panels = 20
  const h = (hi - lo) / panels
  let total = 0
  for (let j = 0; j < panels; j++) {
    for (let i = 0; i < 32; i++) total += h * (weights[i] as number) * f(lo + h * (j + (nodes[i] as number)))
  }
  return total
}

/** ∫ g dF por Gauss–Legendre en escala de probabilidad (g acotada). */
function expectation(d: ParameterDistribution, g: (x: number) => number, nodes = 96): number {
  const { nodes: u, weights } = gaussLegendre01(nodes)
  let total = 0
  for (let i = 0; i < nodes; i++) total += (weights[i] as number) * g(quantileOf(d, u[i] as number))
  return total
}

describe('Beta(a, b)', () => {
  it('cuantiles con forma cerrada: uniforme, Beta(a, 1), Beta(1, b) y arcoseno', () => {
    for (const p of PROBS) {
      expect(betaQuantile(p, 1, 1)).toBe(p)
      expect(betaQuantile(p, 3.5, 1)).toBeCloseTo(p ** (1 / 3.5), 12)
      expect(betaQuantile(p, 1, 4.2)).toBeCloseTo(1 - (1 - p) ** (1 / 4.2), 12)
      expect(betaQuantile(p, 0.5, 0.5)).toBeCloseTo(Math.sin((Math.PI * p) / 2) ** 2, 12)
    }
  })

  it('P(Beta(k, n − k + 1) ≤ x) = P(Binomial(n, x) ≥ k)', () => {
    const n = 13
    const x = 0.6
    for (const k of [1, 5, 9, 13]) {
      let tail = 0
      for (let j = k; j <= n; j++) tail += binomialPmf(j, n, x)
      expect(betaCdf(x, k, n - k + 1)).toBeCloseTo(tail, 13)
    }
  })

  it('el cuantil invierte la distribución, también con parámetros grandes o chicos', () => {
    const cases: [number, number][] = [
      [0.5, 3],
      [2, 2],
      [9, 5],
      [0.7, 40],
      [250.5, 260.5],
      [2, 502],
    ]
    for (const [a, b] of cases) {
      for (const p of PROBS) {
        const x = betaQuantile(p, a, b)
        expect(Math.abs(betaCdf(x, a, b) - p) / Math.min(p, 1 - p)).toBeLessThan(1e-9)
      }
    }
  })

  it('Beta(9, 5): IC de credibilidad del 95 % [0,3857; 0,8614]', () => {
    const { lower, upper } = equalTailInterval(betaDistribution(9, 5), 0.05)
    expect(lower).toBeCloseTo(0.3857, 4)
    expect(upper).toBeCloseTo(0.8614, 4)
  })

  it('la densidad integra 1 y su media es a/(a + b)', () => {
    const d = betaDistribution(9, 5)
    expect(integrate((x) => betaPdf(x, 9, 5), 0, 1)).toBeCloseTo(1, 12)
    expect(integrate((x) => x * betaPdf(x, 9, 5), 0, 1)).toBeCloseTo(meanOf(d), 12)
    expect(integrate((x) => (x - meanOf(d)) ** 2 * betaPdf(x, 9, 5), 0, 1)).toBeCloseTo(sdOf(d) ** 2, 12)
  })

  it('bordes de la densidad', () => {
    expect(betaPdf(0, 0.5, 2)).toBe(Infinity)
    expect(betaPdf(0, 1, 3)).toBeCloseTo(3, 12)
    expect(betaPdf(0, 2, 3)).toBe(0)
    expect(betaPdf(1, 2, 1)).toBeCloseTo(2, 12)
    expect(betaPdf(1.2, 2, 2)).toBe(0)
  })
})

describe('Gamma(α, β)', () => {
  it('con forma entera, P(Gamma(n, β) ≤ x) = P(Poisson(βx) ≥ n)', () => {
    for (const [n, rate, x] of [
      [1, 1, 0.7],
      [3, 2, 1.1],
      [12, 0.5, 30],
    ] as const) {
      let below = 0
      for (let k = 0; k < n; k++) below += Math.exp(-rate * x + k * Math.log(rate * x) - logFactorial(k))
      expect(gammaCdf(x, n, rate)).toBeCloseTo(1 - below, 13)
      expect(gammaUpperTail(x, n, rate)).toBeCloseTo(below, 13)
    }
  })

  it('cuantiles: exponencial, χ²₁/2 y valores de R (qgamma(c(0,025; 0,975), 2))', () => {
    for (const p of PROBS) {
      expect(gammaQuantile(p, 1, 2.5)).toBeCloseTo(-Math.log1p(-p) / 2.5, 12)
      expect(gammaQuantile(p, 0.5, 1)).toBeCloseTo(standardNormalQuantile((1 + p) / 2) ** 2 / 2, 11)
    }
    expect(gammaQuantile(0.025, 2, 1)).toBeCloseTo(0.2422093, 7)
    expect(gammaQuantile(0.975, 2, 1)).toBeCloseTo(5.571643, 6)
    expect(gammaQuantile(0.975, 2, 4)).toBeCloseTo(5.571643 / 4, 6)
  })

  it('la densidad tiene media α/β y desvío √α/β', () => {
    const d = gammaDistribution(7, 6)
    expect(integrate((x) => gammaPdf(x, 7, 6), 0, 20)).toBeCloseTo(1, 12)
    expect(integrate((x) => x * gammaPdf(x, 7, 6), 0, 20)).toBeCloseTo(meanOf(d), 12)
    expect(integrate((x) => (x - 7 / 6) ** 2 * gammaPdf(x, 7, 6), 0, 20)).toBeCloseTo(sdOf(d) ** 2, 12)
    expect(gammaPdf(0, 0.5, 1)).toBe(Infinity)
    expect(gammaPdf(0, 1, 3)).toBe(3)
    expect(gammaPdf(0, 2, 3)).toBe(0)
  })
})

describe('resúmenes de una distribución', () => {
  it('moda (MAP), con los casos de borde de la Beta', () => {
    expect(modeOf(betaDistribution(9, 5))).toBeCloseTo(2 / 3, 15)
    expect(modeOf(betaDistribution(1, 1))).toBeNull()
    expect(modeOf(betaDistribution(0.5, 0.5))).toBeNull()
    expect(modeOf(betaDistribution(0.5, 3))).toBe(0)
    expect(modeOf(betaDistribution(1, 3))).toBe(0)
    expect(modeOf(betaDistribution(0.5, 1))).toBe(0)
    expect(modeOf(betaDistribution(3, 1))).toBe(1)
    expect(modeOf(betaDistribution(3, 0.5))).toBe(1)
    expect(modeOf(betaDistribution(1, 0.5))).toBe(1)
    expect(modeOf(gammaDistribution(0.5, 1))).toBe(0)
    expect(modeOf(gammaDistribution(1, 1))).toBe(0)
    expect(modeOf(gammaDistribution(3, 2))).toBe(1)
    expect(modeOf(normalDistribution(1.5, 2))).toBe(1.5)
  })

  it('bordes no acotados', () => {
    expect(unboundedEdges(betaDistribution(0.5, 0.5))).toEqual([0, 1])
    expect(unboundedEdges(betaDistribution(2, 0.5))).toEqual([1])
    expect(unboundedEdges(gammaDistribution(0.5, 1))).toEqual([0])
    expect(unboundedEdges(gammaDistribution(2, 1))).toEqual([])
  })
})

const bernoulliModel: ConjugateModel = { family: 'bernoulli', prior: betaDistribution(2, 2) }
const normalModel: ConjugateModel = { family: 'normal', prior: normalDistribution(0, 1), sigma: 2 }
const exponentialModel: ConjugateModel = { family: 'exponential', prior: gammaDistribution(2, 2) }

describe('actualización conjugada', () => {
  it('Beta(2, 2) con 7 éxitos en 10 da Beta(9, 5)', () => {
    const data = summarize([1, 1, 0, 1, 1, 0, 1, 1, 0, 1])
    expect(data).toEqual({ n: 10, sum: 7 })
    expect(posteriorOf(bernoulliModel, data)).toEqual(betaDistribution(9, 5))
    expect(maximumLikelihood('bernoulli', data)).toBe(0.7)
  })

  it('N(0, 1²) con σ = 2, n = 10 y x̄ = 1,2 da N(0,857; 0,535²)', () => {
    const post = posteriorOf(normalModel, { n: 10, sum: 12 })
    if (post.kind !== 'normal') throw new Error('se esperaba una normal')
    expect(post.mean).toBeCloseTo(6 / 7, 14)
    expect(post.sd).toBeCloseTo(1 / Math.sqrt(3.5), 14)
    expect(maximumLikelihood('normal', { n: 10, sum: 12 })).toBeCloseTo(1.2, 14)
  })

  it('Gamma(2, 2) con 5 observaciones que suman 4 da Gamma(7, 6)', () => {
    expect(posteriorOf(exponentialModel, { n: 5, sum: 4 })).toEqual(gammaDistribution(7, 6))
    expect(maximumLikelihood('exponential', { n: 5, sum: 4 })).toBe(1.25)
  })

  it('sin observaciones el posterior es la prior y no hay verosimilitud ni MLE', () => {
    for (const model of [bernoulliModel, normalModel, exponentialModel]) {
      expect(posteriorOf(model, EMPTY_SUMMARY)).toEqual(model.prior)
      expect(normalizedLikelihood(model, EMPTY_SUMMARY)).toBeNull()
      expect(maximumLikelihood(model.family, EMPTY_SUMMARY)).toBeNull()
    }
  })

  it('actualizar de a una observación da lo mismo que actualizar con toda la muestra', () => {
    const rng = createSeededRandom(6)
    const cases: [ConjugateModel, readonly number[]][] = [
      [bernoulliModel, sampleIID({ family: 'bernoulli', params: { p: 0.3 } }, 25, rng)],
      [normalModel, sampleIID({ family: 'normal', params: { mu: 1, sigma: 2 } }, 25, rng)],
      [exponentialModel, sampleIID({ family: 'exponential', params: { lambda: 1 } }, 25, rng)],
    ]
    for (const [model, sample] of cases) {
      let data = EMPTY_SUMMARY
      let sequential = model
      for (const x of sample) {
        data = addObservation(data, x)
        // El posterior de cada paso pasa a ser la prior del siguiente.
        sequential = { ...sequential, prior: posteriorOf(sequential, { n: 1, sum: x }) } as ConjugateModel
      }
      const batch = posteriorOf(model, summarize(sample))
      for (const p of [0.05, 0.5, 0.95]) {
        expect(quantileOf(sequential.prior, p)).toBeCloseTo(quantileOf(batch, p), 10)
        expect(quantileOf(posteriorOf(model, data), p)).toBeCloseTo(quantileOf(batch, p), 10)
      }
    }
  })

  it('posterior ∝ prior × verosimilitud', () => {
    const cases: [ConjugateModel, { n: number; sum: number }, number[]][] = [
      [bernoulliModel, { n: 10, sum: 7 }, [0.2, 0.5, 0.8]],
      [normalModel, { n: 10, sum: 12 }, [-1, 0.5, 2]],
      [exponentialModel, { n: 5, sum: 4 }, [0.3, 1, 2.5]],
    ]
    for (const [model, data, xs] of cases) {
      const post = posteriorOf(model, data)
      const lik = normalizedLikelihood(model, data)
      if (!lik) throw new Error('falta la verosimilitud')
      const ratios = xs.map((x) => densityAt(post, x) / (densityAt(model.prior, x) * densityAt(lik, x)))
      for (const r of ratios) expect(r / (ratios[0] as number)).toBeCloseTo(1, 12)
    }
  })

  it('verosimilitud normalizada: su moda es el MLE', () => {
    expect(modeOf(normalizedLikelihood(bernoulliModel, { n: 10, sum: 7 }) as ParameterDistribution)).toBeCloseTo(0.7, 15)
    expect(modeOf(normalizedLikelihood(normalModel, { n: 10, sum: 12 }) as ParameterDistribution)).toBeCloseTo(1.2, 15)
    expect(modeOf(normalizedLikelihood(exponentialModel, { n: 5, sum: 4 }) as ParameterDistribution)).toBeCloseTo(
      1.25,
      15,
    )
  })

  it('tamaño muestral equivalente de la prior', () => {
    expect(priorSampleSize(bernoulliModel)).toBe(4)
    expect(priorSampleSize(normalModel)).toBe(4)
    expect(priorSampleSize({ family: 'normal', prior: normalDistribution(0, 0.5), sigma: 2 })).toBe(16)
    expect(priorSampleSize(exponentialModel)).toBe(2)
  })
})

const ALPHA = 0.05

describe('intervalos de credibilidad preparados', () => {
  it('coinciden con el intervalo de colas iguales del posterior', () => {
    const rng = createSeededRandom(11)
    const cases: [ConjugateModel, () => number[]][] = [
      [bernoulliModel, () => sampleIID({ family: 'bernoulli', params: { p: 0.3 } }, 10, rng)],
      [normalModel, () => sampleIID({ family: 'normal', params: { mu: 1, sigma: 2 } }, 10, rng)],
      [exponentialModel, () => sampleIID({ family: 'exponential', params: { lambda: 1 } }, 10, rng)],
    ]
    for (const [model, draw] of cases) {
      const prepared = prepareCredible(model, 10, ALPHA)
      for (let i = 0; i < 5; i++) {
        const data = summarize(draw())
        const expected = equalTailInterval(posteriorOf(model, data), ALPHA)
        const actual = prepared.compute(data)
        expect(actual.lower).toBeCloseTo(expected.lower, 12)
        expect(actual.upper).toBeCloseTo(expected.upper, 12)
      }
    }
  })
})

describe('cobertura frecuentista exacta', () => {
  it('promediada sobre la prior es exactamente el nivel de credibilidad', () => {
    for (const model of [normalModel, exponentialModel]) {
      const prepared = prepareCredible(model, 10, ALPHA)
      expect(expectation(model.prior, (theta) => prepared.coverage(theta), 200)).toBeCloseTo(1 - ALPHA, 4)
    }
    // En la Bernoulli la cobertura salta con p: punto medio en una malla fina de probabilidades.
    const prepared = prepareCredible(bernoulliModel, 10, ALPHA)
    const steps = 20_000
    let total = 0
    for (let i = 0; i < steps; i++) total += prepared.coverage(quantileOf(bernoulliModel.prior, (i + 0.5) / steps))
    expect(total / steps).toBeCloseTo(1 - ALPHA, 3)
  })

  it('con una prior casi plana la normal recupera el 95 %', () => {
    const flat: ConjugateModel = { family: 'normal', prior: normalDistribution(0, 1e6), sigma: 2 }
    expect(prepareCredible(flat, 10, ALPHA).coverage(3)).toBeCloseTo(1 - ALPHA, 8)
  })

  it('con n = 0 es 1 si la prior cubre al parámetro y 0 si no', () => {
    for (const model of [normalModel, exponentialModel]) {
      const prepared = prepareCredible(model, 0, ALPHA)
      const { lower, upper } = equalTailInterval(model.prior, ALPHA)
      expect(prepared.coverage((lower + upper) / 2)).toBe(1)
      expect(prepared.coverage(upper * 1.5 + 1)).toBe(0)
    }
  })

  it('coincide con la simulación, también con priors equivocadas', () => {
    const B = 20_000
    const cases: [ConjugateModel, Parameters<typeof sampleIID>[0], number, number][] = [
      [{ family: 'bernoulli', prior: betaDistribution(8, 4) }, { family: 'bernoulli', params: { p: 0.3 } }, 10, 0.3],
      [normalModel, { family: 'normal', params: { mu: 3, sigma: 2 } }, 5, 3],
      [exponentialModel, { family: 'exponential', params: { lambda: 4 } }, 8, 4],
    ]
    const rng = createSeededRandom(2026)
    for (const [model, population, n, theta] of cases) {
      const prepared = prepareCredible(model, n, ALPHA)
      let covered = 0
      for (let b = 0; b < B; b++) if (contains(prepared.compute(summarize(sampleIID(population, n, rng))), theta)) covered++
      const exact = prepared.coverage(theta)
      expect(exact).toBeGreaterThan(0.1)
      expect(exact).toBeLessThan(0.9)
      expect(Math.abs(covered / B - exact)).toBeLessThan(4 * Math.sqrt((exact * (1 - exact)) / B))
    }
  })
})

describe('nombres de las distribuciones', () => {
  it('coma entre enteros, punto y coma si hay decimales', () => {
    expect(distributionText(betaDistribution(9, 5))).toBe('Beta(9, 5)')
    expect(distributionText(betaDistribution(0.5, 0.5))).toBe('Beta(0,5; 0,5)')
    expect(distributionText(normalDistribution(6 / 7, 1 / Math.sqrt(3.5)))).toBe('N(0,8571; 0,5345²)')
    expect(distributionText(gammaDistribution(7, 6))).toBe('Gamma(7, 6)')
    expect(distributionTex(betaDistribution(9, 5))).toBe('\\operatorname{Beta}(9,\\, 5)')
    expect(distributionTex(normalDistribution(0, 1))).toBe('\\mathcal{N}(0,\\, 1^2)')
  })
})
