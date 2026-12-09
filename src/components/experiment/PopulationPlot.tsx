import { scaleLinear } from 'd3-scale'
import { useMemo } from 'react'
import { XAxis, YAxis } from '../plots/Axes'
import { DensityCurve } from '../plots/DensityCurve'
import { makeLayout } from '../plots/layout'
import { MassStems } from '../plots/MassStems'
import { PlotFrame } from '../plots/PlotFrame'
import { type PopulationModel, withModel } from '../../core/distributions/registry'
import type { Domain } from '../../core/plotting/domains'
import { populationGeometry } from './geometry'

interface PopulationPlotProps {
  model: PopulationModel
  domain: Domain
  width: number
  height: number
  /** Tope común del eje vertical cuando se comparan varias poblaciones (por defecto, el propio). */
  yTop?: number
  /** Título accesible (por defecto «Población»; con dos poblaciones, «Población 1»…). */
  title?: string
}

/** Distribución poblacional: PDF (curva con relleno tenue) o PMF (tallos). */
export function PopulationPlot({ model, domain, width, height, yTop: sharedTop, title = 'Población' }: PopulationPlotProps) {
  const layout = makeLayout(width, height, domain)
  const { isPmf, density, support, masses, yTop: ownTop } = useMemo(() => populationGeometry(model, domain), [model, domain])
  const yTop = sharedTop ?? ownTop
  const y = scaleLinear().domain([0, yTop]).range([layout.innerHeight, 0])
  const description = withModel(model, (d, params) =>
    `${d.name}: ${d.parameters.map((p) => `${p.label} = ${params[p.id]}`).join(', ')}.`,
  )

  return (
    <PlotFrame width={width} height={height} title={title} description={description}>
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
