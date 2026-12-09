/**
 * Gráfico central de la estadística bayesiana, sobre el eje del parámetro:
 * - el posterior con relleno (protagonista), con el intervalo de credibilidad
 *   sombreado más fuerte;
 * - la prior en línea discontinua y la verosimilitud normalizada (área 1) en
 *   línea punteada;
 * - marcas de la media a posteriori, el MAP y el MLE, y el valor verdadero.
 *
 * El eje x es fijo (lo decide la vista); el eje y sigue al pico de las curvas
 * visibles con una transición suave.
 */
import { scaleLinear } from 'd3-scale'
import { area, line } from 'd3-shape'
import { useMemo } from 'react'
import { useTweened } from '../animation/useTweened'
import { XAxis, YAxis } from '../plots/Axes'
import { makeLayout } from '../plots/layout'
import { Legend, type LegendItem } from '../plots/Legend'
import { TrueValueLine } from '../plots/Markers'
import { PlotFrame } from '../plots/PlotFrame'
import { distributionText } from '../../core/bayes/describe'
import {
  densityAt,
  type ParameterDistribution,
  quantileOf,
  supportOf,
  unboundedEdges,
} from '../../core/bayes/distribution'
import { formatNumber, formatPercent } from '../../core/format/number'
import type { Interval } from '../../core/intervals/types'
import type { Domain } from '../../core/plotting/domains'
import { niceUpper } from '../../core/plotting/scales'
import './bayes.css'

/** Resúmenes del posterior que se marcan; null = oculto (o inexistente). */
export interface PosteriorMarks {
  mean: number | null
  map: number | null
  mle: number | null
  interval: Interval | null
  /** Nivel de credibilidad del intervalo (0,95). */
  level: number
}

export interface PosteriorPlotProps {
  domain: Domain
  posterior: ParameterDistribution
  /** null = prior oculta. */
  prior: ParameterDistribution | null
  /** Verosimilitud normalizada; null = oculta o sin observaciones. */
  likelihood: ParameterDistribution | null
  marks: PosteriorMarks
  /** Valor verdadero del parámetro; null = oculto. */
  truth: number | null
  /** Símbolo del parámetro en texto plano (p, μ, λ). */
  symbol: string
  width: number
  height: number
}

const GRID_POINTS = 400
const DENSE_POINTS = 240

type Point = readonly [number, number]

/**
 * Malla de evaluación: uniforme en el dominio visible, más una malla densa
 * donde está la masa (para posteriors muy angostos con n grande), más puntos
 * que se acercan a un borde no acotado sin tocarlo. Devuelve también el pico
 * sobre la malla uniforme (sin los puntos junto a la singularidad).
 */
function evaluate(d: ParameterDistribution, domain: Domain): { points: Point[]; peak: number } {
  const [s0, s1] = supportOf(d)
  const lo = Math.max(domain[0], s0)
  const hi = Math.min(domain[1], s1)
  if (!(hi > lo)) return { points: [], peak: 0 }
  const edges = unboundedEdges(d).filter((edge) => edge >= lo && edge <= hi)
  const step = (hi - lo) / GRID_POINTS
  const xs: number[] = []
  for (let i = 0; i <= GRID_POINTS; i++) xs.push(lo + i * step)
  const q0 = Math.max(lo, quantileOf(d, 1e-5))
  const q1 = Math.min(hi, quantileOf(d, 1 - 1e-5))
  if (q1 > q0) {
    const dense = (q1 - q0) / DENSE_POINTS
    for (let i = 0; i <= DENSE_POINTS; i++) xs.push(q0 + i * dense)
  }
  for (const edge of edges) {
    const inward = edge === lo ? 1 : -1
    for (const f of [0.5, 0.2, 0.1, 0.05, 0.02, 0.01]) xs.push(edge + inward * step * f)
  }
  xs.sort((a, b) => a - b)
  const points: Point[] = []
  let peak = 0
  for (const x of xs) {
    if (edges.includes(x)) continue
    const v = densityAt(d, x)
    points.push([x, v])
    // Junto a un borde no acotado la densidad crece sin límite: no cuenta para el pico.
    const nearSingularity = edges.some((edge) => Math.abs(x - edge) < step)
    if (!nearSingularity && Number.isFinite(v)) peak = Math.max(peak, v)
  }
  return { points, peak }
}

export function PosteriorPlot({ domain, posterior, prior, likelihood, marks, truth, symbol, width, height }: PosteriorPlotProps) {
  const layout = makeLayout(width, height, domain)
  const { x, innerWidth, innerHeight } = layout

  const posteriorCurve = useMemo(() => evaluate(posterior, domain), [posterior, domain])
  const priorCurve = useMemo(() => (prior ? evaluate(prior, domain) : null), [prior, domain])
  const likelihoodCurve = useMemo(() => (likelihood ? evaluate(likelihood, domain) : null), [likelihood, domain])

  const peak = Math.max(posteriorCurve.peak, priorCurve?.peak ?? 0, likelihoodCurve?.peak ?? 0)
  const yTop = useTweened(niceUpper(peak))
  const y = scaleLinear().domain([0, yTop]).range([innerHeight, 0])
  const clampY = (v: number) => y(Number.isFinite(v) ? Math.min(v, yTop) : yTop)

  const linePath = (points: readonly Point[]) =>
    line<Point>()
      .x((p) => x(p[0]))
      .y((p) => clampY(p[1]))(points) ?? ''
  const areaPath = (points: readonly Point[]) =>
    area<Point>()
      .x((p) => x(p[0]))
      .y0(y(0))
      .y1((p) => clampY(p[1]))(points) ?? ''

  const { interval } = marks
  let intervalArea = ''
  if (interval) {
    const a = Math.max(interval.lower, domain[0])
    const b = Math.min(interval.upper, domain[1])
    if (b > a) {
      const inside = posteriorCurve.points.filter((p) => p[0] > a && p[0] < b)
      intervalArea = areaPath([[a, densityAt(posterior, a)], ...inside, [b, densityAt(posterior, b)]])
    }
  }

  const visible = (v: number | null): v is number => v !== null && v >= domain[0] && v <= domain[1]
  const heightAt = (v: number) => clampY(densityAt(posterior, v))

  const legend: LegendItem[] = [{ swatch: 'area', tone: 'posterior', label: 'Posterior' }]
  if (interval) legend.push({ swatch: 'bar', tone: 'credible', label: `Intervalo de credibilidad ${formatPercent(marks.level)}` })
  if (prior) legend.push({ swatch: 'dashed', tone: 'prior', label: 'Prior' })
  if (likelihood) legend.push({ swatch: 'dotted', tone: 'likelihood', label: 'Verosimilitud (normalizada)' })
  if (marks.mean !== null) legend.push({ swatch: 'true-value', tone: 'posterior', label: 'Media a posteriori' })
  if (marks.map !== null) legend.push({ swatch: 'dot', tone: 'posterior', label: 'MAP' })
  if (marks.mle !== null) legend.push({ swatch: 'diamond', tone: 'likelihood', label: 'MLE' })

  const descriptionParts = [`Posterior ${distributionText(posterior)}`]
  if (marks.mean !== null) descriptionParts.push(`media ${formatNumber(marks.mean)}`)
  if (interval) {
    descriptionParts.push(
      `intervalo de credibilidad del ${formatPercent(marks.level)} [${formatNumber(interval.lower)}; ${formatNumber(interval.upper)}]`,
    )
  }
  if (marks.map !== null) descriptionParts.push(`MAP ${formatNumber(marks.map)}`)
  if (marks.mle !== null) descriptionParts.push(`MLE ${formatNumber(marks.mle)}`)
  if (prior) descriptionParts.push(`prior ${distributionText(prior)}`)
  if (truth !== null) descriptionParts.push(`valor verdadero ${symbol} = ${formatNumber(truth)}`)

  return (
    <div className="posterior-plot">
      <PlotFrame width={width} height={height} title={`Distribución a posteriori de ${symbol}`} description={`${descriptionParts.join('; ')}.`}>
        <YAxis y={y} innerWidth={innerWidth} label="Densidad" />
        <XAxis x={x} innerHeight={innerHeight} label={symbol} />

        <g className="bayes-posterior" aria-hidden="true">
          <path className="posterior-area" d={areaPath(posteriorCurve.points)} />
          {intervalArea && <path className="credible-area" d={intervalArea} />}
          <path className="posterior-line" d={linePath(posteriorCurve.points)} />
        </g>
        {priorCurve && <path className="prior-line" d={linePath(priorCurve.points)} aria-hidden="true" />}
        {likelihoodCurve && <path className="likelihood-line" d={linePath(likelihoodCurve.points)} aria-hidden="true" />}

        {interval &&
          [interval.lower, interval.upper].map((v, i) => {
            if (!visible(v)) return null
            // Cada extremo se rotula por fuera de la banda, salvo que no entre en el gráfico.
            const text = formatNumber(v)
            const room = text.length * 7 + 6
            const outside = i === 0 ? x(v) - room >= 0 : x(v) + room <= innerWidth
            const toLeft = i === 0 ? outside : !outside
            return (
              <text
                key={i}
                className="credible-bound"
                x={x(v) + (toLeft ? -4 : 4)}
                y={innerHeight - 6}
                textAnchor={toLeft ? 'end' : 'start'}
                aria-hidden="true"
              >
                {text}
              </text>
            )
          })}
        {visible(marks.mean) && (
          <line className="posterior-mean" x1={x(marks.mean)} x2={x(marks.mean)} y1={y(0)} y2={heightAt(marks.mean)} aria-hidden="true" />
        )}
        {visible(marks.map) && <circle className="posterior-map" cx={x(marks.map)} cy={heightAt(marks.map)} r={4.5} aria-hidden="true" />}
        {visible(marks.mle) && (
          <path className="mle-marker" d={`M ${x(marks.mle)} ${innerHeight - 7} l 6 7 l -6 7 l -6 -7 z`} aria-hidden="true" />
        )}
        {truth !== null && <TrueValueLine x={x} value={truth} innerHeight={innerHeight} symbol={symbol} />}
      </PlotFrame>
      <Legend items={legend} />
    </div>
  )
}
