/**
 * Gráfico del estadístico de prueba: densidad bajo H₀ con la región de
 * rechazo sombreada (su área es α), valores críticos, y la distribución de
 * los estadísticos simulados (puntos con B < 100, histograma de densidad
 * desde B = 100) en la misma escala. Los bins se alinean con los valores
 * críticos, así ninguna barra queda partida entre «rechaza» y «no rechaza».
 */
import { scaleLinear } from 'd3-scale'
import { area } from 'd3-shape'
import { useMemo } from 'react'
import { XAxis, YAxis } from '../plots/Axes'
import { DensityCurve } from '../plots/DensityCurve'
import { makeLayout } from '../plots/layout'
import { Legend, type LegendItem } from '../plots/Legend'
import { LastEstimateMarker, OverflowMarker } from '../plots/Markers'
import { PlotFrame } from '../plots/PlotFrame'
import { formatInteger, formatNumber } from '../../core/format/number'
import { type NullDensity } from '../../core/hypothesis/nullDistribution'
import { alignBins } from '../../core/hypothesis/statisticBins'
import { inRegion, type RejectionRegion } from '../../core/hypothesis/types'
import { type BinSpec, makeBinSpec } from '../../core/plotting/binning'
import type { Domain } from '../../core/plotting/domains'
import { buildEstimateMarks } from '../../core/plotting/estimateMarks'
import { overflowOf } from '../../core/plotting/overflow'
import { densityGrid, niceUpper } from '../../core/plotting/scales'
import './hypothesis.css'

export interface StatisticPlotProps {
  domain: Domain
  /** Estadísticos simulados en orden de llegada (el último es el más reciente). */
  statistics: readonly number[]
  nullDensity: NullDensity
  region: RejectionRegion
  /** Símbolo del estadístico en texto plano (z, t, X²). */
  statisticSymbol: string
  /** Bins impuestos (p. ej. uno por valor posible del estadístico discreto); si no, se eligen y alinean. */
  bins?: BinSpec
  width: number
  height: number
  aggregateThreshold?: number
}

const MAX_DOT = 8
const MIN_BIN_PX = 8

export function StatisticPlot({
  domain,
  statistics,
  nullDensity,
  region,
  statisticSymbol,
  bins: fixedBins,
  width,
  height,
  aggregateThreshold = 100,
}: StatisticPlotProps) {
  const layout = makeLayout(width, height, domain)
  const { x, innerWidth, innerHeight } = layout
  const pxPerUnit = innerWidth / (domain[1] - domain[0])
  const bins = useMemo(
    () => fixedBins ?? alignBins(makeBinSpec({ domain, spread: nullDensity.spread, minWidth: MIN_BIN_PX / pxPerUnit }), region),
    [fixedBins, domain, nullDensity.spread, pxPerUnit, region],
  )
  const marks = useMemo(
    () => buildEstimateMarks({ values: statistics, domain, bins, lattice: null, quantitative: true, aggregateThreshold }),
    [statistics, domain, bins, aggregateThreshold],
  )

  // Escala vertical común (densidad) para la curva bajo H₀ y los datos.
  const grid = useMemo(
    () => densityGrid(domain, nullDensity.support, 400, nullDensity.unboundedAt),
    [domain, nullDensity.support, nullDensity.unboundedAt],
  )
  // Pico de la curva sobre una grilla uniforme (sin el punto no acotado, como en VIS-01).
  const nullPeak = useMemo(() => {
    let peak = 0
    for (const v of densityGrid(domain, nullDensity.support, 400)) {
      if (v === nullDensity.unboundedAt) continue
      const d = nullDensity.density(v)
      if (Number.isFinite(d)) peak = Math.max(peak, d)
    }
    return peak
  }, [domain, nullDensity])
  const marksTop = marks.kind === 'empty' ? 0 : marks.top
  const yTop = niceUpper(Math.max(marksTop, nullPeak))
  const y = scaleLinear().domain([0, yTop]).range([innerHeight, 0])

  // Región de rechazo: área bajo la densidad nula fuera del intervalo de aceptación.
  const regionPaths = useMemo(() => {
    const pieces: [number, number][] = []
    if (region.lower !== null && region.lower > domain[0]) pieces.push([domain[0], region.lower])
    if (region.upper !== null && region.upper < domain[1]) pieces.push([region.upper, domain[1]])
    const path = area<number>()
      .x((v) => x(v))
      .y0(y(0))
      .y1((v) => {
        const d = nullDensity.density(v)
        return y(Number.isFinite(d) ? Math.min(yTop, d) : yTop)
      })
    return pieces.map(([a, b]) => path([a, ...grid.filter((v) => v > a && v < b), b]) ?? '')
  }, [region, domain, grid, x, y, yTop, nullDensity])

  const rejects = (v: number) => inRegion(region, v)
  const columnPx = marks.kind === 'dots' ? marks.columnWidth * pxPerUnit : 0
  let dotDiameter = 0
  if (marks.kind === 'dots') dotDiameter = Math.max(1.5, Math.min(MAX_DOT, columnPx - 1, y(0) - y(marks.unit)))
  const lastValue = statistics.at(-1)
  const overflow = overflowOf(statistics, domain)
  const rejected = useMemo(() => statistics.filter((v) => inRegion(region, v)).length, [statistics, region])

  const legend: LegendItem[] = [
    { swatch: 'line', tone: 'reference', label: `Densidad de ${statisticSymbol} bajo H₀` },
    { swatch: 'bar', tone: 'rejection-area', label: 'Región de rechazo (área α bajo H₀)' },
  ]
  if (marks.kind !== 'empty') {
    const swatch = marks.kind === 'dots' ? 'dot' : 'bar'
    legend.push(
      { swatch, tone: 'keeps', label: `${statisticSymbol} simulados: no rechazan` },
      { swatch, tone: 'rejects', label: 'rechazan' },
    )
  }
  if (lastValue !== undefined) legend.push({ swatch: 'last', tone: 'observation', label: 'Último estadístico' })

  const criticalText = [region.lower, region.upper]
    .filter((c): c is number => c !== null)
    .map((c) => formatNumber(c))
    .join(' y ')
  const description =
    statistics.length === 0
      ? `Sin estadísticos todavía. Se rechaza H₀ si ${statisticSymbol} cae más allá de ${criticalText}.`
      : `${formatInteger(statistics.length)} ${statistics.length === 1 ? 'estadístico' : 'estadísticos'}; ${formatInteger(rejected)} en la región de rechazo; último ${formatNumber(lastValue as number)}.`

  return (
    <div className="statistic-plot">
      <PlotFrame width={width} height={height} title={`Distribución del estadístico ${statisticSymbol}`} description={description}>
        <YAxis y={y} innerWidth={innerWidth} label="Densidad" />
        <XAxis x={x} innerHeight={innerHeight} label={statisticSymbol} />

        {regionPaths.map((d, i) => (
          <path key={i} className="rejection-area" d={d} aria-hidden="true" />
        ))}

        {marks.kind === 'bars' &&
          marks.bars.map((b) => (
            <rect
              key={b.x0}
              className={`statistic-bar ${rejects((b.x0 + b.x1) / 2) ? 'is-rejects' : 'is-keeps'}`}
              x={x(b.x0) + 0.5}
              y={y(b.height)}
              width={Math.max(1, x(b.x1) - x(b.x0) - 1)}
              height={Math.max(0, y(0) - y(b.height))}
            />
          ))}
        {marks.kind === 'dots' &&
          marks.dots.map((d, i) => (
            <circle
              key={i}
              className={`statistic-dot ${rejects(d.x) ? 'is-rejects' : 'is-keeps'}${d.isLast ? ' is-last' : ''}`}
              cx={x(d.x)}
              cy={y((d.level + 0.5) * marks.unit)}
              r={dotDiameter / 2}
            />
          ))}

        <DensityCurve
          x={x}
          y={y}
          density={nullDensity.density}
          support={nullDensity.support}
          unboundedAt={nullDensity.unboundedAt}
          variant="reference"
        />

        {[region.lower, region.upper].map((c, i) =>
          c === null || c < domain[0] || c > domain[1] ? null : (
            <g key={i} className="critical-value" aria-hidden="true">
              <line x1={x(c)} x2={x(c)} y1={0} y2={innerHeight} />
              <text x={x(c)} y={-4} textAnchor="middle">
                {formatNumber(c)}
              </text>
            </g>
          ),
        )}

        {lastValue !== undefined && <LastEstimateMarker x={x} value={lastValue} innerHeight={innerHeight} />}
        <OverflowMarker side="left" count={overflow.below} limit={domain[0]} innerWidth={innerWidth} innerHeight={innerHeight} noun={['estadísticos', 'estadístico']} />
        <OverflowMarker side="right" count={overflow.above} limit={domain[1]} innerWidth={innerWidth} innerHeight={innerHeight} noun={['estadísticos', 'estadístico']} />
      </PlotFrame>
      <Legend items={legend} />
    </div>
  )
}
