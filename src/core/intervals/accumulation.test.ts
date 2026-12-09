import { describe, expect, it } from 'vitest'
import { addToTally, EMPTY_TALLY, meanWidthOf } from './accumulation'
import { levelNote } from './levels'

describe('acumulación de intervalos', () => {
  const compute = (m: number) => ({ lower: m - 1, upper: m + 2 })

  it('cuenta los que contienen al parámetro (intervalo cerrado) y suma los anchos', () => {
    const tally = addToTally(EMPTY_TALLY, compute, [0, 1, 5], 2)
    expect(tally).toEqual({ covered: 2, widthSum: 9 })
    expect(addToTally(tally, compute, [3], 2)).toEqual({ covered: 3, widthSum: 12 })
    expect(meanWidthOf(tally, 3)).toBe(3)
    expect(meanWidthOf(EMPTY_TALLY, 0)).toBeNull()
  })

  it('aclaración del nivel según cómo se cumple', () => {
    expect(levelNote('exact')).toBeNull()
    expect(levelNote('asymptotic')).toBe('asintótico')
    expect(levelNote('approximate')).toBe('aproximado')
  })
})
