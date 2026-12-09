/**
 * Casos de revisión del gráfico del estadístico y la barra de rechazos (SÓLO
 * desarrollo). Datos con fuente determinista y los tests reales.
 */
import { useMemo } from 'react'
import { StatisticPlot } from '../components/hypothesis/StatisticPlot'
import { CoverageBar } from '../components/intervals/CoverageBar'
import { usePlotWidth } from '../components/plots/usePlotWidth'
import type { NormalParams } from '../core/distributions/normal'
import { formatPercent } from '../core/format/number'
import { chiSquareTestVariance, tTestMean, zTestMean } from '../core/hypothesis/normalTests'
import { nullDensityOf } from '../core/hypothesis/nullDistribution'
import type { Alternative, TestProcedure } from '../core/hypothesis/types'
import { type NormalSummary, summarizeNormal } from '../core/intervals/normalProcedures'
import { satterthwaiteDegrees, summarizeTwoNormal, welchStandardError } from '../core/intervals/twoSampleProcedures'
import { studentTUpperQuantile } from '../core/statistics/studentT'
import type { Domain } from '../core/plotting/domains'
import { createSeededRandom } from '../core/random/seeded'
import { sampleIID } from '../core/sampling/sample'

interface TestCase {
  title: string
  test: TestProcedure<'normal', NormalSummary>
  truth: NormalParams
  n: number
  B: number
  alternative: Alternative
  nullValue: number
  domain: Domain
}

const cases: TestCase[] = [
  { title: 't bilateral, H₀ verdadera (μ = 0), n = 10, B = 30: puntos', test: tTestMean, truth: { mu: 0, sigma: 2 }, n: 10, B: 30, alternative: 'two-sided', nullValue: 0, domain: [-5, 5] },
  { title: 't bilateral, H₀ verdadera, B = 2000: histograma (rechazos ≈ α)', test: tTestMean, truth: { mu: 0, sigma: 2 }, n: 10, B: 2000, alternative: 'two-sided', nullValue: 0, domain: [-5, 5] },
  { title: 't bilateral, H₀ falsa (μ = 1, σ = 2), B = 2000: potencia ≈ 29 %', test: tTestMean, truth: { mu: 1, sigma: 2 }, n: 10, B: 2000, alternative: 'two-sided', nullValue: 0, domain: [-5, 6] },
  { title: 't unilateral H₁: μ > 0, μ = 1, B = 2000', test: tTestMean, truth: { mu: 1, sigma: 2 }, n: 10, B: 2000, alternative: 'greater', nullValue: 0, domain: [-5, 6] },
  { title: 'χ² bilateral, H₀: σ² = 4 verdadera, n = 10, B = 2000', test: chiSquareTestVariance, truth: { mu: 0, sigma: 2 }, n: 10, B: 2000, alternative: 'two-sided', nullValue: 4, domain: [0, 30] },
  { title: 'z bilateral, μ = 2, σ = 1, n = 10 (δ ≈ 6,3): desborde a la derecha', test: zTestMean, truth: { mu: 2, sigma: 1 }, n: 10, B: 500, alternative: 'two-sided', nullValue: 0, domain: [-5, 6] },
]

function GalleryCase({ c, width }: { c: TestCase; width: number }) {
  const { prepared, statistics, rejected } = useMemo(() => {
    const rng = createSeededRandom(41)
    const prepared = c.test.prepare(c.truth, c.n, 0.05, c.alternative, c.nullValue)
    const statistics: number[] = []
    let rejected = 0
    for (let b = 0; b < c.B; b++) {
      const stats = summarizeNormal(sampleIID({ family: 'normal', params: c.truth }, c.n, rng))
      statistics.push(prepared.statistic(stats))
      if (prepared.rejects(stats)) rejected += 1
    }
    return { prepared, statistics, rejected }
  }, [c])
  const exact = prepared.rejectionProbability(c.truth)
  const h0True = Math.abs(exact - 0.05) < 1e-4
  return (
    <section className="gallery-case">
      <h3>{c.title}</h3>
      <StatisticPlot
        domain={c.domain}
        statistics={statistics}
        nullDensity={nullDensityOf(prepared.nullDistribution)}
        region={prepared.region}
        statisticSymbol={c.test.statisticTex === 'X^2' ? 'X²' : c.test.statisticTex.toLowerCase()}
        width={width}
        height={260}
      />
      <CoverageBar
        covered={rejected}
        total={c.B}
        level={0.05}
        labels={{ summary: 'Rechazan H₀', empty: 'Todavía no hay muestras', nominal: `α = ${formatPercent(0.05)}` }}
        tones={['rejects', 'keeps']}
        reference={h0True ? null : { value: exact, label: 'potencia' }}
      />
    </section>
  )
}

/**
 * Welch con decisiones reales: el crítico de cada muestra usa su ν̂, así que la
 * región dibujada (con ν de las σ verdaderas) es aproximada y hay barras partidas.
 */
function WelchCase({ B, width }: { B: number; width: number }) {
  const { statistics, decisions, critical } = useMemo(() => {
    const rng = createSeededRandom(43)
    const [n1, n2, s1, s2] = [10, 10, 2, 1]
    const statistics: number[] = []
    const decisions: boolean[] = []
    for (let b = 0; b < B; b++) {
      const stats = summarizeTwoNormal(
        sampleIID({ family: 'normal', params: { mu: 1, sigma: s1 } }, n1, rng),
        sampleIID({ family: 'normal', params: { mu: 0, sigma: s2 } }, n2, rng),
      )
      const t = (stats.mean1 - stats.mean2) / welchStandardError(stats, n1, n2)
      const nu = satterthwaiteDegrees(stats.variance1, n1, stats.variance2, n2)
      statistics.push(t)
      decisions.push(Math.abs(t) > studentTUpperQuantile(0.025, nu))
    }
    const critical = studentTUpperQuantile(0.025, satterthwaiteDegrees(s1 * s1, n1, s2 * s2, n2))
    return { statistics, decisions, critical }
  }, [B])
  return (
    <section className="gallery-case">
      <h3>Welch, μ₁ − μ₂ = 1, n₁ = n₂ = 10, B = {B}: región aproximada (ν ≈ 13,2) y decisiones reales</h3>
      <StatisticPlot
        domain={[-5, 6]}
        statistics={statistics}
        decisions={decisions}
        approximateRegion
        nullDensity={nullDensityOf({ kind: 't', df: satterthwaiteDegrees(4, 10, 1, 10) })}
        region={{ lower: -critical, upper: critical }}
        statisticSymbol="t"
        width={width}
        height={260}
      />
    </section>
  )
}

export function HypothesisGallery() {
  const { ref, width } = usePlotWidth<HTMLDivElement>()
  return (
    <div ref={ref}>
      <h2>Tests de hipótesis: estadístico y barra de rechazos</h2>
      {cases.map((c) => (
        <GalleryCase key={c.title} c={c} width={width} />
      ))}
      <WelchCase B={60} width={width} />
      <WelchCase B={3000} width={width} />
    </div>
  )
}
