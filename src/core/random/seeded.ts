import type { RandomSource } from './random'

/**
 * Generador pseudoaleatorio determinista (mulberry32) para TESTS.
 * No forma parte del producto: la aplicación nunca expone ni usa semillas.
 */
export function createSeededRandom(seed: number): RandomSource {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Envuelve una fuente y cuenta cuántas veces se la invocó (para tests). */
export function countingRandom(source: RandomSource): { rng: RandomSource; calls: () => number } {
  let calls = 0
  return {
    rng: () => {
      calls += 1
      return source()
    },
    calls: () => calls,
  }
}
