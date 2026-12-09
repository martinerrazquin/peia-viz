/**
 * Casos de revisión de la pila de intervalos y la barra de cobertura (SÓLO
 * desarrollo). Datos generados con fuente determinista y los procedimientos
 * reales; el nivel se puede cambiar para ver el recálculo y la transición.
 */
import { useMemo, useState } from 'react'
import { CoverageBar } from '../components/intervals/CoverageBar'
import { IntervalStack } from '../components/intervals/IntervalStack'
import type { StackedInterval } from '../components/intervals/stackLayout'
import { usePlotWidth } from '../components/plots/usePlotWidth'
import type { NormalParams } from '../core/distributions/normal'
import { formatPercent } from '../core/format/number'
import { contains, tallyCoverage } from '../core/intervals/coverage'
import { CONFIDENCE_LEVELS } from '../core/intervals/levels'
import {
  chiSquareVariance,
  type NormalSummary,
  summarizeNormal,
  tMeanUnknownSigma,
} from '../core/intervals/normalProcedures'
import type { IntervalProcedure } from '../core/intervals/types'
import type { Domain } from '../core/plotting/domains'
import { createSeededRandom } from '../core/random/seeded'
import { sampleIID } from '../core/sampling/sample'

interface IntervalCase {
  title: string
  procedure: IntervalProcedure<'normal', NormalSummary>
  params: NormalParams
  n: number
  B: number
  domain: Domain
  symbol: string
  levelNote?: string
  reference?: { value: number; label: string }
}

const PARAMS: NormalParams = { mu: 0, sigma: 2 }

const cases: IntervalCase[] = [
  { title: 'Media con t, n = 10, B = 0 (estado inicial)', procedure: tMeanUnknownSigma, params: PARAMS, n: 10, B: 0, domain: [-8, 8], symbol: 'μ' },
  { title: 'Media con t, n = 10, B = 1', procedure: tMeanUnknownSigma, params: PARAMS, n: 10, B: 1, domain: [-8, 8], symbol: 'μ' },
  { title: 'Media con t, n = 10, B = 37', procedure: tMeanUnknownSigma, params: PARAMS, n: 10, B: 37, domain: [-8, 8], symbol: 'μ' },
  { title: 'Media con t, n = 10, B = 1000 (últimos 100)', procedure: tMeanUnknownSigma, params: PARAMS, n: 10, B: 1000, domain: [-8, 8], symbol: 'μ' },
  { title: 'Media con t, n = 2, B = 100 (t₁ = 12,7: intervalos recortados)', procedure: tMeanUnknownSigma, params: PARAMS, n: 2, B: 100, domain: [-8, 8], symbol: 'μ' },
  { title: 'Varianza con χ², n = 10, B = 300 (eje propio desde 0)', procedure: chiSquareVariance, params: PARAMS, n: 10, B: 300, domain: [0, 20], symbol: 'σ²' },
  { title: 'Barra con nivel asintótico y nivel exacto (como tendrá Wald), B = 200', procedure: tMeanUnknownSigma, params: PARAMS, n: 10, B: 200, domain: [-8, 8], symbol: 'μ', levelNote: 'asintótico', reference: { value: 0.912, label: 'nivel exacto' } },
]

function IntervalCaseView({ c, width, seed }: { c: IntervalCase; width: number; seed: number }) {
  const [levelIndex, setLevelIndex] = useState(1)
  const [showParameter, setShowParameter] = useState(true)
  const { alpha, level } = CONFIDENCE_LEVELS[levelIndex] ?? { alpha: 0.05, level: 0.95 }
  const parameter = c.procedure.target === 'mu' ? c.params.mu : c.params.sigma ** 2

  // Muestras fijas: el nivel recalcula sobre los mismos estadísticos.
  const summaries = useMemo(() => {
    const rng = createSeededRandom(seed)
    return Array.from({ length: c.B }, () => summarizeNormal(sampleIID({ family: 'normal', params: c.params }, c.n, rng)))
  }, [c, seed])

  const intervals: StackedInterval[] = useMemo(() => {
    const prepared = c.procedure.prepare(c.params, c.n, alpha)
    return summaries.map((stats, i) => {
      const interval = prepared.compute(stats)
      const estimate = c.procedure.target === 'mu' ? stats.mean : stats.variance
      return { ...interval, id: i + 1, estimate, covers: contains(interval, parameter) }
    })
  }, [summaries, c, alpha, parameter])

  const tally = tallyCoverage(intervals, parameter)

  return (
    <section className="gallery-case">
      <h2>{c.title}</h2>
      <div className="gallery-controls">
        {CONFIDENCE_LEVELS.map((l, i) => (
          <button key={l.level} type="button" aria-pressed={i === levelIndex} onClick={() => setLevelIndex(i)}>
            {formatPercent(l.level)}
          </button>
        ))}
        <label>
          <input type="checkbox" checked={showParameter} onChange={(e) => setShowParameter(e.target.checked)} /> Mostrar{' '}
          {c.symbol}
        </label>
      </div>
      <IntervalStack
        intervals={intervals.slice(-100)}
        total={intervals.length}
        domain={c.domain}
        parameter={parameter}
        showParameter={showParameter}
        parameterSymbol={c.symbol}
        width={width}
        height={340}
        emptyMessage="Generá una muestra para ver su intervalo."
      />
      <CoverageBar covered={tally.covered} total={tally.total} level={level} levelNote={c.levelNote} reference={c.reference} />
    </section>
  )
}

export function IntervalGallery() {
  const { ref, width } = usePlotWidth<HTMLDivElement>()
  return (
    <div ref={ref}>
      <h2 className="gallery-section">Intervalos de confianza (VIS-02, etapa 2)</h2>
      {cases.map((c, i) => (
        <IntervalCaseView key={c.title} c={c} width={width} seed={2000 + i} />
      ))}
    </div>
  )
}
