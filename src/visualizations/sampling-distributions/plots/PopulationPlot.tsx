import { scaleLinear } from 'd3-scale'
import { useMemo } from 'react'
import { XAxis, YAxis } from '../../../components/plots/Axes'
import { DensityCurve } from '../../../components/plots/DensityCurve'
import { makeLayout } from '../../../components/plots/layout'
import { MassStems } from '../../../components/plots/MassStems'
import { PlotFrame } from '../../../components/plots/PlotFrame'
import { distributions, type PopulationModel, withModel } from '../../../core/distributions/registry'
import type { Domain } from '../../../core/plotting/domains'
import { densityGrid, niceUpper } from '../../../core/plotting/scales'

interface PopulationPlotProps {
  model: PopulationModel
  domain: Domain
  width: number
  height: number
}

/** Distribución poblacional: PDF (curva con relleno tenue) o PMF (tallos). */
export function PopulationPlot({ model, domain, width, height }: PopulationPlotProps) {
  const layout = makeLayout(width, height, domain)
  const def = distributions[model.family]
  const isPmf = def.measure === 'pmf'

  const { density, support, masses, peak } = useMemo(
    () =>
      withModel(model, (d, params) => {
        const sup = d.support(params)
        const density = (x: number) => d.density(params, x)
        if (sup.type === 'points') {
          const masses = sup.points.map((x) => ({ x, probability: density(x) }))
          return { density, support: [sup.points[0] ?? 0, sup.points.at(-1) ?? 0] as const, masses, peak: 1 }
        }
        const support = [sup.lower, sup.upper] as const
        const peak = Math.max(...densityGrid(domain, support, 400).map(density))
        return { density, support, masses: [], peak }
      }),
    [model, domain],
  )

  // PMF: el eje de probabilidad incluye siempre 1 (VIS-01 §7.3).
  const yTop = isPmf ? 1 : niceUpper(peak)
  const y = scaleLinear().domain([0, yTop]).range([layout.innerHeight, 0])
  const description = withModel(model, (d, params) =>
    `${d.name}: ${d.parameters.map((p) => `${p.label} = ${params[p.id]}`).join(', ')}.`,
  )

  return (
    <PlotFrame width={width} height={height} title="Población" description={description}>
      <YAxis y={y} innerWidth={layout.innerWidth} label={isPmf ? 'Probabilidad' : 'Densidad'} />
      <XAxis x={layout.x} innerHeight={layout.innerHeight} label="x" />
      {isPmf ? (
        <MassStems x={layout.x} y={y} masses={masses} variant="population" />
      ) : (
        <DensityCurve x={layout.x} y={y} density={density} support={support} variant="population" fill />
      )}
    </PlotFrame>
  )
}
