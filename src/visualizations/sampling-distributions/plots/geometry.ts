/**
 * Geometría compartida entre los gráficos de VIS-01 y la capa de animación
 * (las partículas parten de la curva poblacional y aterrizan donde queda cada
 * punto de la muestra).
 */
import { makeLayout } from '../../../components/plots/layout'
import { type PopulationModel, withModel } from '../../../core/distributions/registry'
import type { Domain } from '../../../core/plotting/domains'
import { layoutSample, type SampleLayout } from '../../../core/plotting/sampleLayout'
import { densityGrid, niceUpper } from '../../../core/plotting/scales'

export interface PopulationGeometry {
  isPmf: boolean
  density: (x: number) => number
  support: readonly [number, number]
  masses: { x: number; probability: number }[]
  /** Tope del eje vertical (PMF: siempre 1). */
  yTop: number
}

/** Geometría de la población (compartida con la animación: las partículas parten de la curva). */
export function populationGeometry(model: PopulationModel, domain: Domain): PopulationGeometry {
  return withModel(model, (d, params) => {
    const sup = d.support(params)
    const density = (x: number) => d.density(params, x)
    if (sup.type === 'points') {
      const masses = sup.points.map((x) => ({ x, probability: density(x) }))
      // PMF: el eje de probabilidad incluye siempre 1 (VIS-01 §7.3).
      return { isPmf: true, density, support: [sup.points[0] ?? 0, sup.points.at(-1) ?? 0] as const, masses, yTop: 1 }
    }
    const support = [sup.lower, sup.upper] as const
    const peak = Math.max(...densityGrid(domain, support, 400).map(density))
    return { isPmf: false, density, support, masses: [], yTop: niceUpper(peak) }
  })
}

/** Disposición de la muestra para un ancho/alto dados (compartida con la animación). */
export function sampleLayoutFor(
  domain: Domain,
  observations: readonly number[],
  discrete: boolean,
  width: number,
  height: number,
): SampleLayout {
  const { x, innerHeight } = makeLayout(width, height, domain)
  const xs = observations.map((v) => (v >= domain[0] && v <= domain[1] ? x(v) : NaN))
  return layoutSample({ xs, values: observations, innerHeight, discrete })
}

