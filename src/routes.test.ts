import { describe, expect, it } from 'vitest'
import { routeFor, routeHash } from './routes'

describe('rutas', () => {
  it('resuelve VIS-01 y VIS-02 y manda lo desconocido al inicio', () => {
    expect(routeFor(routeHash['sampling-distributions'])).toBe('sampling-distributions')
    expect(routeFor(routeHash['confidence-intervals'])).toBe('confidence-intervals')
    expect(routeFor(routeHash['two-sample-intervals'])).toBe('two-sample-intervals')
    expect(routeFor(routeHash['hypothesis-tests'])).toBe('hypothesis-tests')
    expect(routeFor(routeHash['two-sample-tests'])).toBe('two-sample-tests')
    expect(routeFor(routeHash.bayesian)).toBe('bayesian')
    expect(routeFor('')).toBe('home')
    expect(routeFor('#/')).toBe('home')
    expect(routeFor('#/otra-cosa')).toBe('home')
  })
})
