import { describe, expect, it } from 'vitest'
import { posteriorOf } from '../../core/bayes/conjugate'
import { betaDistribution, gammaDistribution, normalDistribution } from '../../core/bayes/distribution'
import { MAX_OBSERVATIONS } from './config'
import { dataText, detailTex, priorWeightText, updateTex } from './formulas'
import {
  activePreset,
  conjugateModelOf,
  initialUpdateState,
  parameterDomainOf,
  remainingObservations,
  type UpdateState,
  updateReducer,
} from './state'

function run(state: UpdateState, ...actions: Parameters<typeof updateReducer>[1][]): UpdateState {
  return actions.reduce(updateReducer, state)
}

describe('modo actualización', () => {
  it('arranca con Bernoulli p = 0,3, prior Beta(2, 2) y sin observaciones', () => {
    const s = initialUpdateState()
    expect(s.population).toEqual({ family: 'bernoulli', params: { p: 0.3 } })
    expect(conjugateModelOf(s).prior).toEqual(betaDistribution(2, 2))
    expect(s.data).toEqual({ n: 0, sum: 0 })
    expect(activePreset('bernoulli', s.hyper)).toBe('weak')
    expect(s.display).toMatchObject({ mean: true, interval: true, mle: true, map: false, likelihood: true })
  })

  it('una tanda queda pendiente hasta confirmarla; después cuenta en (n, Σx)', () => {
    const drawn = run(initialUpdateState(), { type: 'draw', values: [1, 0, 1] })
    expect(drawn.pending?.values).toEqual([1, 0, 1])
    expect(drawn.data.n).toBe(0)
    const committed = run(drawn, { type: 'commit', id: drawn.pending?.id ?? -1 })
    expect(committed.pending).toBeNull()
    expect(committed.observations).toEqual([1, 0, 1])
    expect(committed.data).toEqual({ n: 3, sum: 2 })
    expect(posteriorOf(conjugateModelOf(committed), committed.data)).toEqual(betaDistribution(4, 3))
  })

  it('una confirmación vieja no hace nada; una tanda nueva confirma la anterior', () => {
    const first = run(initialUpdateState(), { type: 'draw', values: [1] })
    const second = run(first, { type: 'draw', values: [0, 0] })
    expect(second.observations).toEqual([1])
    expect(second.pending?.values).toEqual([0, 0])
    const stale = run(second, { type: 'commit', id: first.pending?.id ?? -1 })
    expect(stale).toBe(second)
  })

  it('cambiar la prior conserva la muestra; cambiar la población la descarta', () => {
    const withData = run(initialUpdateState(), { type: 'draw', values: [1, 1] }, { type: 'commit', id: 1 })
    const newPrior = run(withData, { type: 'preset', values: { a: 1, b: 1 } })
    expect(newPrior.data).toEqual({ n: 2, sum: 2 })
    expect(activePreset('bernoulli', newPrior.hyper)).toBe('uniform')
    const slider = run(newPrior, { type: 'hyper', id: 'a', value: 3.5 })
    expect(activePreset('bernoulli', slider.hyper)).toBeNull()
    expect(conjugateModelOf(slider).prior).toEqual(betaDistribution(3.5, 1))
    const newPopulation = run(slider, { type: 'param', id: 'p', value: 0.6 })
    expect(newPopulation.population.params).toEqual({ p: 0.6 })
    expect(newPopulation.data).toEqual({ n: 0, sum: 0 })
    expect(newPopulation.observations).toEqual([])
  })

  it('«Nueva muestra» vuelve a la prior, también con una tanda en camino', () => {
    const s = run(initialUpdateState(), { type: 'draw', values: [1] }, { type: 'commit', id: 1 }, { type: 'draw', values: [0] })
    const cleared = run(s, { type: 'clear' })
    expect(cleared.observations).toEqual([])
    expect(cleared.pending).toBeNull()
    expect(cleared.data).toEqual({ n: 0, sum: 0 })
  })

  it(`no pasa de ${MAX_OBSERVATIONS} observaciones`, () => {
    const many = Array.from({ length: MAX_OBSERVATIONS - 5 }, () => 0)
    let s = run(initialUpdateState(), { type: 'draw', values: many }, { type: 'commit', id: 1 })
    expect(remainingObservations(s)).toBe(5)
    s = run(s, { type: 'draw', values: Array.from({ length: 10 }, () => 1) })
    expect(s.pending?.values).toHaveLength(5)
    s = run(s, { type: 'commit', id: s.pending?.id ?? -1 })
    expect(remainingObservations(s)).toBe(0)
    expect(run(s, { type: 'draw', values: [1] })).toBe(s)
  })

  it('nivel y toggles', () => {
    const s = run(initialUpdateState(), { type: 'level', index: 3 }, { type: 'display', key: 'map', value: true })
    expect(s.levelIndex).toBe(3)
    expect(s.display.map).toBe(true)
    expect(run(s, { type: 'level', index: 9 })).toBe(s)
  })
})

describe('modelos Normal y Gamma–Exponencial', () => {
  it('cambiar de modelo pone su población y su prior por defecto, y conserva nivel y toggles', () => {
    const before = run(initialUpdateState(), { type: 'level', index: 0 }, { type: 'display', key: 'map', value: true })
    const normal = run(before, { type: 'family', family: 'normal' })
    expect(normal.population).toEqual({ family: 'normal', params: { mu: 1, sigma: 2 } })
    expect(conjugateModelOf(normal)).toEqual({ family: 'normal', prior: normalDistribution(0, 1), sigma: 2 })
    expect(normal.levelIndex).toBe(0)
    expect(normal.display.map).toBe(true)
    const exponential = run(normal, { type: 'family', family: 'exponential' })
    expect(conjugateModelOf(exponential)).toEqual({ family: 'exponential', prior: gammaDistribution(2, 2) })
  })

  it('el σ del modelo normal es el de la población', () => {
    const s = run(initialUpdateState('normal'), { type: 'param', id: 'sigma', value: 3 })
    const model = conjugateModelOf(s)
    expect(model.family === 'normal' && model.sigma).toBe(3)
  })

  it('ejes del parámetro: no dependen de la muestra y contienen al valor verdadero y a la prior', () => {
    expect(parameterDomainOf(initialUpdateState())).toEqual([0, 1])
    const normal = initialUpdateState('normal')
    const [n0, n1] = parameterDomainOf(normal)
    expect(n0).toBeLessThanOrEqual(-5)
    expect(n1).toBeGreaterThanOrEqual(7)
    const withData = run(normal, { type: 'draw', values: [1, 2, 3] }, { type: 'commit', id: 1 })
    expect(parameterDomainOf(withData)).toEqual([n0, n1])
    // Una prior muy vaga no aplasta todo: se recorta a m₀ ± 3σ.
    const vague = run(normal, { type: 'hyper', id: 's0', value: 10 })
    expect(parameterDomainOf(vague)).toEqual([-6, 8])
    // Una prior informativa lejos de μ se ve entera.
    const far = run(normal, { type: 'hyper', id: 'm0', value: -10 })
    expect(parameterDomainOf(far)[0]).toBeLessThanOrEqual(-12.6)
    const [e0, e1] = parameterDomainOf(initialUpdateState('exponential'))
    expect(e0).toBe(0)
    expect(e1).toBe(4)
  })
})

describe('fórmulas', () => {
  it('Bernoulli, Gamma y Normal con números', () => {
    const beta = conjugateModelOf(initialUpdateState())
    expect(updateTex(beta, { n: 10, sum: 7 })).toBe(
      '\\operatorname{Beta}(2,\\, 2) \\;\\longrightarrow\\; \\operatorname{Beta}(2 + 7,\\; 2 + 3) = \\operatorname{Beta}(9,\\, 5)',
    )
    expect(updateTex(beta, { n: 0, sum: 0 })).toContain('\\text{posterior} = \\text{prior}')
    const gamma = conjugateModelOf(initialUpdateState('exponential'))
    expect(updateTex(gamma, { n: 5, sum: 4.13 })).toContain('\\operatorname{Gamma}(2 + 5;\\; 2 + 4{,}13)')
    const normal = conjugateModelOf(initialUpdateState('normal'))
    const detail = detailTex(normal, { n: 10, sum: 12 }) ?? ''
    expect(detail).toContain('= 3{,}5')
    expect(detail).toContain('= 0{,}8571')
    expect(detailTex(beta, { n: 10, sum: 7 })).toBeNull()
  })

  it('peso de la prior y datos en texto', () => {
    expect(priorWeightText(conjugateModelOf(initialUpdateState()))).toBe(
      'Vale como 4 observaciones previas: 2 éxitos y 2 fracasos.',
    )
    expect(priorWeightText(conjugateModelOf(initialUpdateState('normal')))).toBe(
      'Vale como σ²/s₀² = 4 observaciones previas con media 0.',
    )
    expect(priorWeightText(conjugateModelOf(initialUpdateState('exponential')))).toBe(
      'Vale como 2 observaciones previas que suman 2.',
    )
    expect(dataText('bernoulli', { n: 1, sum: 1 })).toBe('1 éxito en 1 observación')
    expect(dataText('normal', { n: 10, sum: 12 })).toBe('10 observaciones, x̄ = 1,2')
  })
})

describe('reproducción continua', () => {
  const step = (s: UpdateState, x: number) => {
    const drawn = updateReducer(s, { type: 'draw', values: [x] })
    return updateReducer(drawn, { type: 'commit', id: drawn.pending?.id ?? -1 })
  }

  it('sigue con la prior, el nivel y la velocidad; se detiene al vaciar la muestra o cambiar la población', () => {
    let s = updateReducer(initialUpdateState(), { type: 'play', playing: true })
    expect(s.playing).toBe(true)
    s = step(step(s, 1), 0)
    s = updateReducer(s, { type: 'preset', values: { a: 1, b: 1 } })
    s = updateReducer(s, { type: 'level', index: 2 })
    s = updateReducer(s, { type: 'speed', speed: 2 })
    expect(s.playing).toBe(true)
    expect(s.data).toEqual({ n: 2, sum: 1 })
    expect(updateReducer(s, { type: 'clear' }).playing).toBe(false)
    expect(updateReducer(s, { type: 'param', id: 'p', value: 0.5 }).playing).toBe(false)
    const other = updateReducer(s, { type: 'family', family: 'normal' })
    expect(other.playing).toBe(false)
    expect(other.speed).toBe(2)
  })

  it('se detiene sola al llenar la muestra y no arranca si está llena', () => {
    let s = updateReducer(initialUpdateState(), { type: 'draw', values: Array.from({ length: MAX_OBSERVATIONS - 1 }, () => 0) })
    s = updateReducer(s, { type: 'commit', id: s.pending?.id ?? -1 })
    s = updateReducer(s, { type: 'play', playing: true })
    s = step(s, 1)
    expect(s.observations).toHaveLength(MAX_OBSERVATIONS)
    expect(s.playing).toBe(false)
    expect(updateReducer(s, { type: 'play', playing: true }).playing).toBe(false)
  })
})
