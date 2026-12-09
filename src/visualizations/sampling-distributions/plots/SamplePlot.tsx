import { XAxis } from '../../../components/plots/Axes'
import { makeLayout } from '../../../components/plots/layout'
import { OverflowMarker } from '../../../components/plots/Markers'
import { PlotFrame } from '../../../components/plots/PlotFrame'
import { SampleDots } from '../../../components/plots/SampleDots'
import { formatInteger } from '../../../core/format/number'
import type { Domain } from '../../../core/plotting/domains'
import { overflowOf } from '../../../core/plotting/overflow'

interface SamplePlotProps {
  domain: Domain
  observations: readonly number[]
  discrete: boolean
  width: number
  height: number
}

/** Muestra actual: n puntos sobre el mismo eje x que la población. */
export function SamplePlot({ domain, observations, discrete, width, height }: SamplePlotProps) {
  const layout = makeLayout(width, height, domain)
  const inside = observations.filter((v) => v >= domain[0] && v <= domain[1])
  const overflow = overflowOf(observations, domain)
  const description =
    observations.length === 0
      ? 'Todavía no hay muestra.'
      : `Muestra de ${formatInteger(observations.length)} observaciones.`
  return (
    <PlotFrame width={width} height={height} title="Muestra actual" description={description}>
      <XAxis x={layout.x} innerHeight={layout.innerHeight} label="x" />
      <SampleDots x={layout.x} observations={inside} innerHeight={layout.innerHeight} discrete={discrete} />
      <OverflowMarker side="left" count={overflow.below} limit={domain[0]} innerWidth={layout.innerWidth} innerHeight={layout.innerHeight} noun="obs." />
      <OverflowMarker side="right" count={overflow.above} limit={domain[1]} innerWidth={layout.innerWidth} innerHeight={layout.innerHeight} noun="obs." />
    </PlotFrame>
  )
}
