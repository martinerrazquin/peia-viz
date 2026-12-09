import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { RangeSlider } from '../../components/controls/RangeSlider'
import { Select, type SelectOption } from '../../components/controls/Select'
import '../../components/controls/controls.css'
import { ExperimentPlayback } from '../../components/experiment/ExperimentPlayback'
import '../../components/experiment/experiment.css'
import { sharedPopulationGeometries } from '../../components/experiment/geometry'
import { PopulationColumn } from '../../components/experiment/PopulationColumn'
import { limitMessage, MAX_ANIMATED_OBSERVATIONS } from '../../components/experiment/runner'
import { BATCH_REFRESH_MS, useThrottledWhile } from '../../components/experiment/useThrottledWhile'
import { AlphaSlider } from '../../components/hypothesis/AlphaSlider'
import '../../components/hypothesis/hypothesis.css'
import { TestResults } from '../../components/hypothesis/TestResults'
import '../../components/intervals/intervals.css'
import { Math as TeX } from '../../components/math/Math'
import { usePlotWidth } from '../../components/plots/usePlotWidth'
import { distributions } from '../../core/distributions/registry'
import { formatInteger, formatNumber, formatPercent } from '../../core/format/number'
import { nullDensityOf } from '../../core/hypothesis/nullDistribution'
import type { TwoSampleTestFamily } from '../../core/hypothesis/twoSampleTests'
import { ALTERNATIVES, type Alternative } from '../../core/hypothesis/types'
import { levelNote } from '../../core/intervals/levels'
import { AnimationOverlay, type OverlayGeometry } from './AnimationOverlay'
import { MAX_TESTS, NULL_DIFFERENCE, OFFERED_FAMILIES, PARAMETER_LIMITS } from './config'
import { alternativeLabel, hypothesesTex, testFormula } from './formulas'
import {
  alphaOf,
  differenceOf,
  displayedReplica,
  displayedSamples,
  exactProbabilityLabel,
  exactRejectionProbability,
  isRunning,
  minBinWidthOf,
  nullIsTrue,
  type PopulationIndex,
  testOf,
} from './state'
import { testNotes } from './texts'
import { useTwoSampleTestsController } from './useTwoSampleTestsController'

const familyOptions: SelectOption[] = OFFERED_FAMILIES.map((f) => ({ value: f, label: distributions[f].name }))

const POPULATION_HEIGHT = 150
const SAMPLE_HEIGHT = 92
const PLOT_HEIGHT = 280
const POPULATIONS: readonly PopulationIndex[] = [0, 1]
const STATISTIC_TEXT: Record<string, string> = { Z: 'z', T: 't' }

/** VIS-05 · Tests de hipótesis para dos poblaciones. */
export function TwoSampleTestsView() {
  const { controller, state } = useTwoSampleTestsController()
  const { ref: columnRef, width } = usePlotWidth<HTMLDivElement>()
  const { ref: leftRef, width: leftWidth } = usePlotWidth<HTMLDivElement>(360)
  const { ref: rightRef, width: rightWidth } = usePlotWidth<HTMLDivElement>(360)
  const populationRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const
  const sampleRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const
  const plotRef = useRef<HTMLDivElement>(null)
  const testRowRef = useRef<HTMLElement>(null)
  const [geometry, setGeometry] = useState<OverlayGeometry | null>(null)

  const { config, settings, prepared } = state
  const discrete = distributions[config.family].measure === 'pmf'
  const test = testOf(config)
  const alpha = alphaOf(settings)
  const difference = differenceOf(config)
  const B = state.summaries.length
  const running = isRunning(state)
  const phase = state.pending?.phase ?? null
  const inBatch = state.batch !== null
  const samples = useThrottledWhile(displayedSamples(state), inBatch, BATCH_REFRESH_MS)
  const shown = useThrottledWhile(displayedReplica(state), inBatch, BATCH_REFRESH_MS)
  // Con dos muestras de hasta 500 por réplica, redibujar el histograma en cada bloque del lote traba la
  // página: durante el lote se refresca a lo sumo 4 veces por segundo (la barra sigue al día).
  const plotted = useThrottledWhile(
    useMemo(() => ({ statistics: state.statistics, decisions: state.decisions }), [state.statistics, state.decisions]),
    inBatch,
    BATCH_REFRESH_MS,
  )
  const statisticSymbol = STATISTIC_TEXT[test.statisticTex] ?? test.statisticTex
  const nullDensity = useMemo(() => nullDensityOf(prepared.nullDistribution), [prepared.nullDistribution])
  const populations = useMemo(
    () => sharedPopulationGeometries(config.models, state.populationDomain),
    [config.models, state.populationDomain],
  )
  const pendingStatistic = state.pending ? prepared.statistic(state.pending.stats) : null
  const h0True = nullIsTrue(config, settings)
  const widths = [leftWidth, rightWidth] as const
  const exact = useMemo(
    () => (state.showExactProbability ? exactRejectionProbability(state) : null),
    [state.showExactProbability, state.prepared, state.config], // eslint-disable-line react-hooks/exhaustive-deps
  )

  useLayoutEffect(() => {
    const outer = columnRef.current
    const plot = plotRef.current
    const row = testRowRef.current
    const columns = [leftRef.current, rightRef.current]
    if (!outer || !plot || !row || columns.some((c) => !c)) return
    const box = outer.getBoundingClientRect()
    const column = (i: 0 | 1) => {
      const col = columns[i] as HTMLDivElement
      return {
        offsetX: col.getBoundingClientRect().left - box.left,
        width: widths[i],
        populationTop: (populationRefs[i].current?.getBoundingClientRect().top ?? 0) - box.top,
        sampleTop: (sampleRefs[i].current?.getBoundingClientRect().top ?? 0) - box.top,
        populationHeight: POPULATION_HEIGHT,
        sampleHeight: SAMPLE_HEIGHT,
      }
    }
    const next: OverlayGeometry = {
      width,
      columns: [column(0), column(1)],
      plotTop: plot.getBoundingClientRect().top - box.top,
      plotHeight: PLOT_HEIGHT,
      formulaBottom: row.getBoundingClientRect().bottom - box.top,
    }
    setGeometry((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [width, leftWidth, rightWidth, state, columnRef, leftRef, rightRef]) // eslint-disable-line react-hooks/exhaustive-deps

  const last = state.lastCompleted
  const announcement =
    running || B === 0 || !last
      ? ''
      : [
          `Muestras generadas: ${formatInteger(B)}.`,
          `Último estadístico: ${formatNumber(prepared.statistic(last.stats))}, p-valor ${formatNumber(prepared.pValue(last.stats))}; ${prepared.rejects(last.stats) ? 'se rechaza' : 'no se rechaza'} H₀.`,
          `Rechazan H₀: ${formatPercent(state.rejected / B)}.`,
          limitMessage(state, MAX_TESTS, 'tests') ?? '',
        ]
          .filter(Boolean)
          .join(' ')

  const alternativeOptions: SelectOption[] = ALTERNATIVES.map((a) => ({ value: a, label: alternativeLabel(config.family, a) }))
  const alphaText = formatPercent(alpha).replace(' ', '\\,').replace('%', '\\%')
  const formula = testFormula(config.family, prepared, shown?.replica.stats ?? null, alphaText)
  const formulaClass = `estimator-formula test-formula${phase === 'computing' ? ' is-computing' : ''}${shown?.provisional ? ' is-provisional' : ''}`
  const differenceText = discrete ? 'p₁ − p₂' : 'μ₁ − μ₂'
  const largestN = Math.max(...config.sizes)

  return (
    <article className="vis vis-tests vis-two-sample-tests" aria-labelledby="vis05-title">
      <header className="vis-header">
        <h1 id="vis05-title" tabIndex={-1}>
          Tests de hipótesis para dos poblaciones
        </h1>
        <p className="vis-subtitle">
          Tomá una muestra de cada población, compará las dos con un test y mirá con qué frecuencia se rechaza H₀.
        </p>
      </header>

      <div className="vis-setup">
        <Select
          id="family"
          label="Distribución de las poblaciones"
          value={config.family}
          options={familyOptions}
          onChange={(f) => controller.setFamily(f as TwoSampleTestFamily)}
        />
      </div>

      <div className="vis-column" ref={columnRef}>
        <div className="two-populations">
          {POPULATIONS.map((i) => (
            <PopulationColumn
              key={i}
              k={(i + 1) as 1 | 2}
              columnRef={i === 0 ? leftRef : rightRef}
              populationRef={populationRefs[i]}
              sampleRef={sampleRefs[i]}
              model={config.models[i]}
              limits={PARAMETER_LIMITS}
              onParam={(id, value) => controller.setParam(i, id, value)}
              n={config.sizes[i]}
              minN={test.minN}
              onN={(n) => controller.setN(i, n)}
              populationHeight={POPULATION_HEIGHT}
              sampleHeight={SAMPLE_HEIGHT}
              domain={state.populationDomain}
              yTop={populations[i].yTop}
              width={widths[i]}
              discrete={discrete}
              observations={samples[i]}
              estimateSymbol={discrete ? `p̂${i === 0 ? '₁' : '₂'}` : `x̄${i === 0 ? '₁' : '₂'}`}
              emptyMessage={B === 0 && !state.pending ? 'Generá una muestra para comenzar' : undefined}
            />
          ))}
        </div>
        {state.sampleSizeNotice && <p className="control-hint">{state.sampleSizeNotice}</p>}
        {largestN > MAX_ANIMATED_OBSERVATIONS && !state.reducedMotion && (
          <p className="plot-caption">
            La animación muestra hasta {MAX_ANIMATED_OBSERVATIONS} observaciones de cada muestra; el resto se incorpora
            sin animar. El cálculo usa siempre todas.
          </p>
        )}

        {/* Test: hipótesis, α y estadístico de las dos muestras */}
        <section ref={testRowRef} className="stage stage-estimator stage-test" aria-label="Test de las dos muestras">
          <div className="test-controls">
            <span className="test-name">{test.label}</span>
            {test.hasNullValue && (
              <RangeSlider
                id="null-value"
                symbolTex="\Delta_0"
                label="Valor de μ₁ − μ₂ bajo H₀"
                value={settings.nullValue}
                min={NULL_DIFFERENCE.min}
                max={NULL_DIFFERENCE.max}
                step={NULL_DIFFERENCE.step}
                format={(v) => formatNumber(v)}
                onChange={controller.setNullValue}
              />
            )}
            <Select
              id="alternative"
              label="Alternativa"
              value={settings.alternative}
              options={alternativeOptions}
              onChange={(a) => controller.setAlternative(a as Alternative)}
            />
            <AlphaSlider alpha={alpha} onChange={controller.setAlpha} />
          </div>
          <span className="test-hypotheses">
            <TeX tex={hypothesesTex(config.family, settings.alternative, settings.nullValue)} />
          </span>
          <span className={formulaClass}>
            <TeX tex={formula.statistic} />
          </span>
          <span className={`${formulaClass} test-decision`}>{formula.decision && <TeX tex={formula.decision} />}</span>
        </section>

        <TestResults
          plotRef={plotRef}
          plot={{
            domain: state.statisticDomain,
            statistics: plotted.statistics,
            decisions: prepared.regionIsApproximate ? plotted.decisions : undefined,
            approximateRegion: prepared.regionIsApproximate,
            minBinWidth: minBinWidthOf(config),
            nullDensity,
            region: prepared.region,
            statisticSymbol,
            width,
            height: PLOT_HEIGHT,
          }}
          total={B}
          rejected={state.rejected}
          alpha={alpha}
          levelNote={levelNote(test.levelKind)}
          exact={exact === null ? null : { value: exact, label: exactProbabilityLabel(config, settings) }}
          nullIsTrue={h0True}
          truthText={`${differenceText} = ${formatNumber(difference)}`}
          offersExact
          showExact={state.showExactProbability}
          onShowExact={controller.setShowExactProbability}
        />

        <AnimationOverlay
          controller={controller}
          pending={state.pending}
          pendingStatistic={pendingStatistic}
          rejects={state.pending ? prepared.rejects(state.pending.stats) : false}
          geometry={geometry}
          populationDomain={state.populationDomain}
          statisticDomain={state.statisticDomain}
          populations={populations}
          discrete={discrete}
          reducedMotion={state.reducedMotion}
        />
      </div>

      <ExperimentPlayback run={state} actions={controller} maxResults={MAX_TESTS} resultNoun="tests" />
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>

      <details className="explanation">
        <summary>¿Qué estoy observando?</summary>
        <div className="explanation-body">
          <p>
            En cada repetición se extrae una muestra de cada población, independientes entre sí, se calcula el
            estadístico de prueba y se decide: si cae en la región de rechazo, se rechaza H₀. La curva es la
            distribución del estadístico si H₀ fuera verdadera; el área sombreada bajo ella es α.
          </p>
          <p>
            Si H₀ es verdadera, el histograma se parece a la curva y la proporción de rechazos se acerca a α: ésos son
            errores de tipo I. Si H₀ es falsa, el histograma se corre y la proporción de rechazos estima la potencia;
            los que no rechazan son errores de tipo II.
          </p>
          <p>
            Cambiar α o la alternativa{test.hasNullValue ? ', o mover Δ₀,' : ''} recalcula todos los tests sobre las
            mismas muestras. Cambiar las poblaciones o los tamaños empieza de nuevo. En los tests unilaterales, H₀
            incluye todo el lado opuesto a H₁.
          </p>
          {testNotes(config.family).map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      </details>
    </article>
  )
}
