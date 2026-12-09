import { describe, expect, it } from 'vitest'
import { posteriorOf } from '../../core/bayes/conjugate'
import { betaDistribution } from '../../core/bayes/distribution'
import { MAX_OBSERVATIONS } from './config'
import {
  activePreset,
  conjugateModelOf,
  initialUpdateState,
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
