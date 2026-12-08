import { describe, expect, it } from 'vitest'
import { estimatorCatalog, estimatorsFor, findEstimator, targets, trueValue } from './catalog'

describe('catálogo de estimadores', () => {
  it('compatibilidad por familia, en orden', () => {
    expect(estimatorsFor('normal').map((e) => e.id)).toEqual([
      'mean',
      'median',
      'variance-corrected',
      'variance-mle',
    ])
    expect(estimatorsFor('bernoulli').map((e) => e.id)).toEqual(['mean'])
    expect(estimatorsFor('uniform').map((e) => e.id)).toEqual(['max', 'max-corrected', 'twice-mean'])
    expect(estimatorsFor('exponential').map((e) => e.id)).toEqual(['reciprocal-mean', 'reciprocal-mean-corrected'])
  })

  it('identificadores únicos dentro de cada familia', () => {
    const keys = estimatorCatalog.map((e) => `${e.family}/${e.id}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('tamaños mínimos', () => {
    expect(findEstimator('normal', 'variance-corrected').minN).toBe(2)
    expect(findEstimator('normal', 'variance-mle').minN).toBe(2)
    expect(findEstimator('normal', 'median').minN).toBe(1)
  })

  it('media y proporción comparten operación pero no metadatos', () => {
    const m = findEstimator('normal', 'mean')
    const p = findEstimator('bernoulli', 'mean')
    expect(m.estimate).toBe(p.estimate)
    expect(m.label).not.toBe(p.label)
  })

  it('proporción: clave discreta k (§9.1)', () => {
    const p = findEstimator('bernoulli', 'mean')
    const x = [0, 1, 1, 0, 1]
    expect(p.estimate(x)).toBeCloseTo(0.6, 14)
    expect(p.lattice?.key(x)).toBe(3)
    expect(p.lattice?.coordinate(3, 5)).toBe(0.6)
  })

  it('valor verdadero del objetivo', () => {
    expect(trueValue({ family: 'normal', params: { mu: 1, sigma: 2 } }, 'sigma2')).toBe(4)
    expect(trueValue({ family: 'uniform', params: { theta: 5 } }, 'theta')).toBe(5)
    expect(trueValue({ family: 'exponential', params: { lambda: 2 } }, 'lambda')).toBe(2)
    expect(() => trueValue({ family: 'uniform', params: { theta: 5 } }, 'mu')).toThrow()
  })

  it('σ² y λ usan un eje distinto del de la población', () => {
    expect(targets.sigma2.sameUnitsAsX).toBe(false)
    expect(targets.lambda.sameUnitsAsX).toBe(false)
    expect(targets.mu.sameUnitsAsX && targets.p.sameUnitsAsX && targets.theta.sameUnitsAsX).toBe(true)
  })
})
