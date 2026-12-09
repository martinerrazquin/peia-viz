/**
 * Gráfico del estadístico de prueba: densidad bajo H₀ con la región de
 * rechazo sombreada (su área es α), valores críticos, y la distribución de
 * los estadísticos simulados (puntos con B < 100, histograma de densidad
 * desde B = 100) en la misma escala. Los bins se alinean con los valores
 * críticos, así ninguna barra queda partida entre «rechaza» y «no rechaza».
 *
 * Si la región depende de la muestra (Welch: el crítico usa el ν̂ de cada
 * una), se pasan las decisiones reales y una región aproximada para la curva:
 * cada punto toma el color de su decisión y las barras mixtas se parten en
 * dos tramos (abajo los que no rechazan, arriba los que rechazan).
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
import { type BinSpec, binIndex, makeBinSpec } from '../../core/plotting/binning'
import type { Domain } from '../../core/plotting/domains'
import { buildEstimateMarks, type DotMark } from '../../core/plotting/estimateMarks'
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
  /** Decisión real de cada estadístico (alineada con `statistics`); si falta, decide la región. */
  decisions?: readonly boolean[]
  /** ¿La región dibujada es aproximada? Los críticos se rotulan con «≈». */
  approximateRegion?: boolean
  /** Ancho mínimo de bin en unidades del estadístico (p. ej. el paso típico de un estadístico discreto). */
  minBinWidth?: number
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
  decisions,
  approximateRegion = false,
  minBinWidth = 0,
  width,
  height,
  aggregateThreshold = 100,
}: StatisticPlotProps) {
  const layout = makeLayout(width, height, domain)
  const { x, innerWidth, innerHeight } = layout
  const pxPerUnit = innerWidth / (domain[1] - domain[0])
  const bins = useMemo(
    () => {
      if (fixedBins) return fixedBins
      const spec = makeBinSpec({ domain, spread: nullDensity.spread, minWidth: MIN_BIN_PX / pxPerUnit })
      // El mínimo propio del estadístico manda sobre el tope de ~30 bins del dominio.
      return alignBins({ ...spec, width: Math.max(spec.width, minBinWidth) }, region)
    },
    [fixedBins, domain, nullDensity.spread, pxPerUnit, region, minBinWidth],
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
  const decided = (i: number, v: number) => (decisions ? decisions[i] === true : rejects(v))
  // Con decisiones por estadístico: rechazos por bin y puntos reordenados dentro de cada columna.
  const rejectedByBin = useMemo(() => {
    if (!decisions) return null
    const counts = new Map<number, number>()
    statistics.forEach((v, i) => {
      if (decisions[i]) counts.set(binIndex(bins, v), (counts.get(binIndex(bins, v)) ?? 0) + 1)
    })
    return counts
  }, [decisions, statistics, bins])
  const dots = useMemo(() => (marks.kind === 'dots' ? orderedDots(marks.dots, decisions) : []), [marks, decisions])
  const columnPx = marks.kind === 'dots' ? marks.columnWidth * pxPerUnit : 0
  let dotDiameter = 0
  if (marks.kind === 'dots') dotDiameter = Math.max(1.5, Math.min(MAX_DOT, columnPx - 1, y(0) - y(marks.unit)))
  const lastValue = statistics.at(-1)
  const overflow = overflowOf(statistics, domain)
  const rejected = useMemo(
    () => (decisions ? decisions.filter(Boolean).length : statistics.filter((v) => inRegion(region, v)).length),
    [decisions, statistics, region],
  )

  const legend: LegendItem[] = [
    { swatch: 'line', tone: 'reference', label: `Densidad de ${statisticSymbol} bajo H₀` },
    {
      swatch: 'bar',
      tone: 'rejection-area',
      label: approximateRegion ? 'Región de rechazo aproximada (área α)' : 'Región de rechazo (área α bajo H₀)',
    },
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
    .map((c) => `${approximateRegion ? 'aproximadamente ' : ''}${formatNumber(c)}`)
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
          marks.bars.map((b) => {
            const center = (b.x0 + b.x1) / 2
            const left = x(b.x0) + 0.5
            const barWidth = Math.max(1, x(b.x1) - x(b.x0) - 1)
            const rejectedHere = rejectedByBin ? (rejectedByBin.get(binIndex(bins, center)) ?? 0) : rejects(center) ? b.count : 0
            const split = b.height * (1 - rejectedHere / b.count)
            return (
              <g key={b.x0}>
                {split > 0 && (
                  <rect className="statistic-bar is-keeps" x={left} y={y(split)} width={barWidth} height={Math.max(0, y(0) - y(split))} />
                )}
                {rejectedHere > 0 && (
                  <rect className="statistic-bar is-rejects" x={left} y={y(b.height)} width={barWidth} height={Math.max(0, y(split) - y(b.height))} />
                )}
              </g>
            )
          })}
        {marks.kind === 'dots' &&
          dots.map((d) => (
            <circle
              key={d.index}
              className={`statistic-dot ${decided(d.index, statistics[d.index] as number) ? 'is-rejects' : 'is-keeps'}${d.isLast ? ' is-last' : ''}`}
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
                {approximateRegion ? '≈ ' : ''}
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

/** Dentro de cada columna, primero los que no rechazan y encima los que rechazan (cada grupo en orden de llegada). */
function orderedDots(dots: readonly DotMark[], decisions: readonly boolean[] | undefined): readonly DotMark[] {
  if (!decisions) return dots
  const keepsByColumn = new Map<number, number>()
  for (const d of dots) if (!decisions[d.index]) keepsByColumn.set(d.x, (keepsByColumn.get(d.x) ?? 0) + 1)
  const placedKeeps = new Map<number, number>()
  const placedRejects = new Map<number, number>()
  return dots.map((d) => {
    if (decisions[d.index]) {
      const k = placedRejects.get(d.x) ?? 0
      placedRejects.set(d.x, k + 1)
      return { ...d, level: (keepsByColumn.get(d.x) ?? 0) + k }
    }
    const k = placedKeeps.get(d.x) ?? 0
    placedKeeps.set(d.x, k + 1)
    return { ...d, level: k }
  })
}
