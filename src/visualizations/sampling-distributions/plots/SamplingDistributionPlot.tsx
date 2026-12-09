import { scaleLinear } from 'd3-scale'
import { useMemo } from 'react'
import { XAxis, YAxis } from '../../../components/plots/Axes'
import { DensityCurve } from '../../../components/plots/DensityCurve'
import { makeLayout } from '../../../components/plots/layout'
import { Legend, type LegendItem } from '../../../components/plots/Legend'
import { LastEstimateMarker, OverflowMarker, TrueValueLine } from '../../../components/plots/Markers'
import { MassStems } from '../../../components/plots/MassStems'
import { PlotFrame } from '../../../components/plots/PlotFrame'
import { formatInteger, formatNumber } from '../../../core/format/number'
import { makeBinSpec } from '../../../core/plotting/binning'
import type { Domain } from '../../../core/plotting/domains'
import { buildEstimateMarks } from '../../../core/plotting/estimateMarks'
import { overflowOf } from '../../../core/plotting/overflow'
import { densityGrid, niceUpper } from '../../../core/plotting/scales'
import type { DensityReference, TheoryReference } from '../theory/references'

export interface SamplingDistributionPlotProps {
  domain: Domain
  /** Estimaciones exactas en orden de llegada (la última es la más reciente). */
  estimates: readonly number[]
  /** Estimadores en retícula (p̂ = k/n): claves k alineadas con `estimates`. */
  lattice: { keys: readonly number[]; n: number } | null
  /** Escala típica del estimador (sólo para elegir el ancho de bin). */
  spread: number
  /** Referencia exacta visible (null si está oculta o no existe). */
  reference: TheoryReference | null
  /** Aproximación visible (TCL de p̂), dibujada ×1/n sobre el eje de probabilidad. */
  approximation: DensityReference | null
  /** Parámetro verdadero (null: oculto). */
  trueValue: number | null
  /** Símbolo del parámetro en texto plano. */
  targetSymbol: string
  width: number
  height: number
  aggregateThreshold?: number
}

const MAX_DOT = 8
/** Ancho mínimo de bin en píxeles (barras y puntos legibles). */
const MIN_BIN_PX = 8

function densityPeak(ref: DensityReference, domain: Domain, scale = 1): number {
  // Malla regular (sin los puntos extra junto a una singularidad): pico finito para la escala.
  const xs = densityGrid(domain, ref.support, 400).filter((x) => x !== ref.unboundedAt)
  let peak = 0
  for (const x of xs) {
    const v = ref.density(x) * scale
    if (Number.isFinite(v)) peak = Math.max(peak, v)
  }
  return peak
}

/**
 * Distribución muestral empírica (puntos → histograma / barras), con la
 * referencia teórica opcional, el parámetro verdadero y la última estimación.
 */
export function SamplingDistributionPlot({
  domain,
  estimates,
  lattice,
  spread,
  reference,
  approximation,
  trueValue,
  targetSymbol,
  width,
  height,
  aggregateThreshold = 100,
}: SamplingDistributionPlotProps) {
  const layout = makeLayout(width, height, domain)
  const { x, innerWidth, innerHeight } = layout
  const pxPerUnit = innerWidth / (domain[1] - domain[0])
  const bins = useMemo(
    () => (lattice ? null : makeBinSpec({ domain, spread, minWidth: MIN_BIN_PX / pxPerUnit })),
    [lattice, domain, spread, pxPerUnit],
  )
  const quantitative = reference !== null || approximation !== null
  const marks = useMemo(
    () => buildEstimateMarks({ values: estimates, domain, bins, lattice, quantitative, aggregateThreshold }),
    // `estimates` cambia de identidad con cada nueva estimación.
    [estimates, domain, bins, lattice, quantitative, aggregateThreshold],
  )

  const lastValue = estimates.at(-1)
  const showYAxis = quantitative || marks.kind === 'bars'

  // Escala vertical común (densidad o probabilidad) para datos y teoría.
  const latticeScale = lattice ? 1 / lattice.n : 1
  const referencePeak = !reference
    ? 0
    : reference.measure === 'pmf'
      ? Math.max(...reference.masses.map((m) => m.probability))
      : densityPeak(reference, domain)
  const approximationPeak = approximation ? densityPeak(approximation, domain, latticeScale) : 0
  const marksTop = marks.kind === 'empty' ? 0 : marks.top
  const yTop = showYAxis ? niceUpper(Math.max(marksTop, referencePeak, approximationPeak)) : 1
  const y = scaleLinear().domain([0, yTop]).range([innerHeight, 0])

  const columnPx = marks.kind === 'dots' ? marks.columnWidth * pxPerUnit : 0
  const latticePx = lattice ? pxPerUnit / lattice.n : Infinity
  // Retícula densa (n grande): las columnas k/n quedan a menos de MIN_BIN_PX y el
  // ancho de columna ya no limita el punto; se toleran solapes horizontales
  // para que cada estimación siga siendo visible en su k/n exacto.
  const denseLattice = lattice !== null && columnPx < MIN_BIN_PX
  const widthLimit = denseLattice ? MAX_DOT : columnPx - 1
  let dotDiameter = 0
  let dotY: (level: number) => number = () => 0
  if (marks.kind === 'dots') {
    if (marks.quantitative) {
      const unitPx = y(0) - y(marks.unit)
      dotDiameter = Math.min(MAX_DOT, widthLimit, unitPx)
      dotY = (level) => y((level + 0.5) * marks.unit)
    } else {
      dotDiameter = Math.min(MAX_DOT, widthLimit, (innerHeight - 4) / Math.max(1, marks.maxCount))
      dotY = (level) => innerHeight - (level + 0.5) * dotDiameter
    }
    dotDiameter = Math.max(denseLattice ? 3 : 1.5, dotDiameter)
  }

  const overflow = overflowOf(estimates, domain)
  const yLabel = lattice ? 'Frec. relativa / probabilidad' : 'Densidad'
  const unboundedNote =
    reference?.measure === 'pdf' && reference.unboundedAt !== undefined && reference.unboundedAt >= domain[0]
      ? reference.unboundedAt
      : null

  const legend: LegendItem[] = []
  if (marks.kind === 'dots') legend.push({ swatch: 'dot', tone: 'accumulation', label: 'Una estimación por muestra' })
  if (marks.kind === 'bars')
    legend.push({ swatch: 'bar', tone: 'accumulation', label: lattice ? 'Frecuencia relativa simulada' : 'Densidad simulada (histograma)' })
  if (reference)
    legend.push(
      reference.measure === 'pmf'
        ? { swatch: 'stem', tone: 'reference', label: 'Probabilidad exacta' }
        : { swatch: 'line', tone: 'reference', label: 'Densidad teórica exacta' },
    )
  if (approximation) legend.push({ swatch: 'dashed', tone: 'reference', label: 'Aproximación normal (TCL) × 1/n' })
  if (trueValue !== null) legend.push({ swatch: 'true-value', tone: 'true-value', label: `${targetSymbol} verdadero` })
  if (lastValue !== undefined) legend.push({ swatch: 'last', tone: 'observation', label: 'Última estimación' })

  const trueText = trueValue !== null ? ` Valor verdadero ${targetSymbol} = ${formatNumber(trueValue)}.` : ''
  const description =
    estimates.length === 0
      ? `Sin estimaciones todavía.${trueText}`
      : `${formatInteger(estimates.length)} estimaciones; última ${formatNumber(lastValue as number)}.${trueText}`

  return (
    <div className="sampling-distribution-plot">
      <PlotFrame width={width} height={height} title="Distribución muestral" description={description}>
        {showYAxis && <YAxis y={y} innerWidth={innerWidth} label={yLabel} />}
        <XAxis x={x} innerHeight={innerHeight} />

        {marks.kind === 'bars' &&
          marks.bars.map((b) => {
            const x0 = x(b.x0)
            const x1 = x(b.x1)
            // Barras de la retícula: finas y centradas; bins continuos: contiguos con 1 px de separación.
            const w = marks.lattice ? Math.max(1, Math.min(24, (x1 - x0) * 0.6)) : Math.max(1, x1 - x0 - 1)
            const left = marks.lattice ? (x0 + x1) / 2 - w / 2 : x0 + 0.5
            return (
              <rect
                key={b.x0}
                className={`estimate-bar${quantitative ? ' is-faint' : ''}`}
                x={left}
                y={y(b.height)}
                width={w}
                height={Math.max(0, y(0) - y(b.height))}
              />
            )
          })}

        {marks.kind === 'dots' &&
          marks.dots.map((d, i) => (
            <circle
              key={i}
              className={`estimate-dot${d.isLast ? ' is-last' : ''}`}
              cx={x(d.x)}
              cy={dotY(d.level)}
              r={dotDiameter / 2}
            />
          ))}

        {reference?.measure === 'pdf' && (
          <DensityCurve
            x={x}
            y={y}
            density={reference.density}
            support={reference.support}
            unboundedAt={reference.unboundedAt}
            variant="reference"
          />
        )}
        {reference?.measure === 'pmf' && (
          <MassStems
            x={x}
            y={y}
            masses={reference.masses}
            variant="reference"
            headRadius={latticePx >= 10 ? 3 : 0}
            thin={latticePx < 6}
            markersOnly={latticePx < 4}
          />
        )}
        {approximation && (
          <DensityCurve x={x} y={y} density={approximation.density} support={approximation.support} scale={latticeScale} variant="approximation" />
        )}

        {trueValue !== null && <TrueValueLine x={x} value={trueValue} innerHeight={innerHeight} symbol={targetSymbol} />}
        {lastValue !== undefined && <LastEstimateMarker x={x} value={lastValue} innerHeight={innerHeight} />}

        {unboundedNote !== null && (
          <text className="plot-note" x={x(unboundedNote) + 6} y={30}>
            ↑ no acotada en {formatNumber(unboundedNote)}
          </text>
        )}
        <OverflowMarker side="left" count={overflow.below} limit={domain[0]} innerWidth={innerWidth} innerHeight={innerHeight} noun={["estimaciones", "estimación"]} />
        <OverflowMarker side="right" count={overflow.above} limit={domain[1]} innerWidth={innerWidth} innerHeight={innerHeight} noun={["estimaciones", "estimación"]} />
      </PlotFrame>
      {!showYAxis && marks.kind === 'dots' && (
        <p className="plot-caption">La altura de cada pila es la cantidad de estimaciones (sin escala de densidad).</p>
      )}
      <Legend items={legend} />
    </div>
  )
}
