import { describe, expect, it } from 'vitest'
import type { PopulationModel } from '../distributions/registry'
import { findEstimator } from '../estimators/catalog'
import { spreadHint } from '../estimators/spread'
import { createSeededRandom } from '../random/seeded'
import { sampleIID } from '../sampling/sample'
import { sampleVariance } from '../../test-utils/numeric'
import { binCenter, binIndex, countByBin, countByKey, densityHeight, makeBinSpec } from './binning'
import { computeAxes, estimatorDomain, padDomain } from './domains'
import { overflowOf } from './overflow'
import { densityGrid, niceUpper } from './scales'
import { fitStack, stackByCollision } from './stacking'

const normal = (mu: number, sigma: number): PopulationModel => ({ family: 'normal', params: { mu, sigma } })
const mean = findEstimator('normal', 'mean')
const s2 = findEstimator('normal', 'variance-corrected')

describe('computeAxes', () => {
  it('Normal/media: el estimador comparte el eje de la población (μ ± 4σ con margen)', () => {
    const axes = computeAxes(null, { model: normal(0, 2), estimator: mean, relevantUpper: null })
    expect(axes.estimatorOwn).toBeNull()
    expect(axes.population).toEqual(padDomain([-8, 8], 0.04))
    expect(estimatorDomain(axes)).toBe(axes.population)
  })

  it('sólo expande al cambiar parámetros: nunca contrae ni recentra', () => {
    const a = computeAxes(null, { model: normal(0, 2), estimator: mean, relevantUpper: null })
    const b = computeAxes(a, { model: normal(0, 0.5), estimator: mean, relevantUpper: null })
    expect(b.population).toEqual(a.population)
    const c = computeAxes(b, { model: normal(5, 2), estimator: mean, relevantUpper: null })
    expect(c.population[0]).toBe(a.population[0])
    expect(c.population[1]).toBeGreaterThan(a.population[1])
  })

  it('recompone al reiniciar o al cambiar de objetivo', () => {
    const wide = computeAxes(null, { model: normal(0, 5), estimator: mean, relevantUpper: null })
    const recomposed = computeAxes(wide, { model: normal(0, 1), estimator: mean, relevantUpper: null }, true)
    expect(recomposed.population).toEqual(padDomain([-4, 4], 0.04))
    const variance = computeAxes(wide, { model: normal(0, 2), estimator: s2, relevantUpper: 10 })
    expect(variance.estimatorOwn?.[0]).toBe(0)
    expect(variance.estimatorOwn?.[1]).toBeCloseTo(10.4, 10)
  })

  it('σ²: el eje propio arranca en 0, incluye σ² y se conserva al cambiar n salvo expansión', () => {
    const a = computeAxes(null, { model: normal(0, 2), estimator: s2, relevantUpper: 9 })
    const smaller = computeAxes(a, { model: normal(0, 2), estimator: s2, relevantUpper: 6 })
    expect(smaller.estimatorOwn).toEqual(a.estimatorOwn)
    const larger = computeAxes(a, { model: normal(0, 2), estimator: s2, relevantUpper: 20 })
    expect(larger.estimatorOwn?.[1]).toBeGreaterThan(20)
    const noRef = computeAxes(null, { model: normal(0, 2), estimator: s2, relevantUpper: null })
    expect(noRef.estimatorOwn?.[1]).toBeGreaterThanOrEqual(12) // 3σ²
  })

  it('Uniforme: el eje compartido cubre [0, 2θ]', () => {
    const axes = computeAxes(null, {
      model: { family: 'uniform', params: { theta: 5 } },
      estimator: findEstimator('uniform', 'max'),
      relevantUpper: 5,
    })
    expect(axes.population[0]).toBeLessThan(0)
    expect(axes.population[1]).toBeGreaterThan(10)
    expect(axes.estimatorOwn).toBeNull()
  })

  it('Bernoulli: [0, 1] con margen para las masas; Exponencial: eje propio para λ', () => {
    const b = computeAxes(null, {
      model: { family: 'bernoulli', params: { p: 0.3 } },
      estimator: findEstimator('bernoulli', 'mean'),
      relevantUpper: null,
    })
    expect(b.population[0]).toBeCloseTo(-0.12, 12)
    expect(b.population[1]).toBeCloseTo(1.12, 12)
    const e = computeAxes(null, {
      model: { family: 'exponential', params: { lambda: 1 } },
      estimator: findEstimator('exponential', 'reciprocal-mean'),
      relevantUpper: 4,
    })
    expect(e.population[1]).toBeGreaterThan(-Math.log(1e-3))
    expect(e.estimatorOwn?.[0]).toBe(0)
  })
})

describe('bins', () => {
  it('ancho: escala/4, acotado entre el mínimo en píxeles y dominio/30', () => {
    expect(makeBinSpec({ domain: [0, 30], spread: 4, minWidth: 0.1 }).width).toBe(1)
    expect(makeBinSpec({ domain: [0, 30], spread: 2, minWidth: 0.1 }).width).toBe(0.5)
    expect(makeBinSpec({ domain: [0, 30], spread: 0.01, minWidth: 0.1 }).width).toBe(0.1)
    expect(makeBinSpec({ domain: [0, 30], spread: NaN, minWidth: 0.1 }).width).toBe(1)
  })

  it('el valor exacto determina el bin; índices fuera del dominio permitidos', () => {
    const spec = { origin: 0, width: 0.5 }
    expect(binIndex(spec, 0.49)).toBe(0)
    expect(binIndex(spec, 0.5)).toBe(1)
    expect(binIndex(spec, -0.1)).toBe(-1)
    expect(binCenter(spec, 2)).toBe(1.25)
  })

  it('el histograma de densidad integra 1 e incluye todas las realizaciones', () => {
    const rng = createSeededRandom(4)
    const values = Array.from({ length: 1234 }, () => rng() * 10 - 3)
    const spec = makeBinSpec({ domain: [-3, 7], spread: 1, minWidth: 0.01 })
    const counts = countByBin(values, spec)
    let total = 0
    let area = 0
    for (const c of counts.values()) {
      total += c
      area += densityHeight(c, values.length, spec.width) * spec.width
    }
    expect(total).toBe(1234)
    expect(area).toBeCloseTo(1, 12)
  })

  it('conteo por clave entera (retícula k/n): frecuencias relativas suman 1', () => {
    const counts = countByKey([3, 3, 2, 5, 3])
    expect(counts.get(3)).toBe(3)
    expect([...counts.values()].reduce((s, c) => s + c / 5, 0)).toBeCloseTo(1, 14)
  })
})

describe('apilamiento por colisión', () => {
  it('coincidencias se apilan; puntos separados quedan en la base', () => {
    const { levels, height } = stackByCollision([10, 10, 10, 50], 8)
    expect(levels).toEqual([0, 1, 2, 0])
    expect(height).toBe(3)
  })

  it('nunca superpone dos puntos del mismo nivel', () => {
    const rng = createSeededRandom(2)
    const xs = Array.from({ length: 500 }, () => 300 + 80 * (rng() + rng() + rng() - 1.5))
    const d = 6
    const { levels } = stackByCollision(xs, d)
    const byLevel = new Map<number, number[]>()
    xs.forEach((x, i) => byLevel.set(levels[i] as number, [...(byLevel.get(levels[i] as number) ?? []), x]))
    for (const row of byLevel.values()) {
      row.sort((a, b) => a - b)
      for (let i = 1; i < row.length; i++) expect((row[i] as number) - (row[i - 1] as number)).toBeGreaterThanOrEqual(d)
    }
  })

  it('ajusta el radio a la altura disponible o informa desborde', () => {
    const fits = fitStack([10, 10, 10, 10], 100)
    expect(fits.radius).toBe(4)
    expect(fits.overflow).toBe(false)
    const shrinks = fitStack(Array.from({ length: 20 }, () => 10), 100)
    expect(shrinks.radius).toBeLessThan(4)
    expect(shrinks.height * 2 * shrinks.radius).toBeLessThanOrEqual(100)
    const tooMany = fitStack(Array.from({ length: 350 }, () => 10), 100)
    expect(tooMany.overflow).toBe(true)
  })
})

describe('desborde, escalas y mallas', () => {
  it('cuenta valores fuera del dominio sin descartarlos', () => {
    expect(overflowOf([-1, 0, 5, 11, 12], [0, 10])).toEqual({ below: 1, above: 2 })
  })

  it('topes redondos', () => {
    expect(niceUpper(0.63)).toBe(0.7)
    expect(niceUpper(3.7)).toBe(4)
    expect(niceUpper(0)).toBe(1)
  })

  it('la malla incluye los bordes del soporte y evita la singularidad', () => {
    const xs = densityGrid([-1, 3], [0, 2], 100, 0)
    expect(xs).toContain(2)
    expect(xs.some((x) => x === 0)).toBe(false)
    expect(xs.some((x) => x > 0 && x < 0.001)).toBe(true)
  })
})

describe('spreadHint (sólo para bins)', () => {
  it('coincide en orden de magnitud con el desvío simulado', () => {
    const rng = createSeededRandom(6)
    const cases: [PopulationModel, string, string, number][] = [
      [normal(0, 2), 'normal', 'median', 10],
      [{ family: 'uniform', params: { theta: 1 } }, 'uniform', 'max', 20],
      [{ family: 'uniform', params: { theta: 1 } }, 'uniform', 'twice-mean', 5],
      [{ family: 'exponential', params: { lambda: 1 } }, 'exponential', 'reciprocal-mean', 30],
    ]
    for (const [model, family, id, n] of cases) {
      const est = findEstimator(family as never, id)
      const values = Array.from({ length: 3000 }, () => est.estimate(sampleIID(model, n, rng)))
      const ratio = spreadHint(model, est, n) / Math.sqrt(sampleVariance(values))
      expect(ratio).toBeGreaterThan(0.6)
      expect(ratio).toBeLessThan(1.6)
    }
  })
})
