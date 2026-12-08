import { describe, expect, it } from 'vitest'
import { countingRandom, createSeededRandom } from './seeded'

describe('createSeededRandom', () => {
  it('es determinista y está en [0, 1)', () => {
    const a = createSeededRandom(42)
    const b = createSeededRandom(42)
    for (let i = 0; i < 1000; i++) {
      const x = a()
      expect(x).toBe(b())
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })

  it('cuenta llamadas', () => {
    const { rng, calls } = countingRandom(createSeededRandom(1))
    rng()
    rng()
    expect(calls()).toBe(2)
  })
})
