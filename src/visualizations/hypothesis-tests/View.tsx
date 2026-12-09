import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Checkbox } from '../../components/controls/Checkbox'
import { RangeSlider } from '../../components/controls/RangeSlider'
import { Select, type SelectOption } from '../../components/controls/Select'
import { StepSlider } from '../../components/controls/StepSlider'
import '../../components/controls/controls.css'
import { ExperimentPlayback } from '../../components/experiment/ExperimentPlayback'
import '../../components/experiment/experiment.css'
import { populationGeometry } from '../../components/experiment/geometry'
import { PopulationSampleStages } from '../../components/experiment/PopulationSampleStages'
import { limitMessage } from '../../components/experiment/runner'
import { BATCH_REFRESH_MS, useThrottledWhile } from '../../components/experiment/useThrottledWhile'
import { StatisticPlot } from '../../components/hypothesis/StatisticPlot'
import { CoverageBar } from '../../components/intervals/CoverageBar'
import '../../components/intervals/intervals.css'
import { Math as TeX } from '../../components/math/Math'
import { usePlotWidth } from '../../components/plots/usePlotWidth'
import { distributions } from '../../core/distributions/registry'
import { targets } from '../../core/estimators/catalog'
import { mean } from '../../core/estimators/statistics'
import { formatInteger, formatNumber, formatPercent } from '../../core/format/number'
import { type TestFamily, testFamilies, testsFor } from '../../core/hypothesis/catalog'
import { nullDensityOf } from '../../core/hypothesis/nullDistribution'
import { ALTERNATIVES, type Alternative } from '../../core/hypothesis/types'
import { CONFIDENCE_LEVELS } from '../../core/intervals/levels'
import { AnimationOverlay, type OverlayGeometry } from './AnimationOverlay'
import { MAX_TESTS, OFFERED_TESTS, PARAMETER_LIMITS } from './config'
import { alternativeLabel, hypothesesTex, statisticTex } from './formulas'
import {
  alphaOf,
  displayedReplica,
  displayedSample,
  exactProbabilityLabel,
  exactRejectionProbability,
  isRunning,
  nullIsTrue,
  nullValueSpecOf,
  offersExactProbability,
  parameterOf,
  sameUnitsAsX,
  statisticBinsOf,
  testOf,
} from './state'
import { testNote } from './texts'
import { useTestsController } from './useTestsController'
import './hypothesis-tests.css'

/** Sólo familias con algún test ofrecido (en esta etapa, Normal). */
const familyOptions: SelectOption[] = testFamilies
  .filter((f) => testsFor(f).some((t) => OFFERED_TESTS.has(t.id)))
  .map((f) => ({ value: f, label: distributions[f].name }))

const POPULATION_HEIGHT = 150
const SAMPLE_HEIGHT = 92
const PLOT_HEIGHT = 280
/** α en orden creciente para el slider (los niveles se guardan como 1 − α). */
const ALPHAS = CONFIDENCE_LEVELS.map((l) => l.alpha).sort((a, b) => a - b)
const STATISTIC_TEXT: Record<string, string> = { Z: 'z', T: 't', 'X^2': 'X²' }

/** VIS-04 · Tests de hipótesis (una población). */
export function HypothesisTestsView() {
  const { controller, state } = useTestsController()
  const { ref: columnRef, width } = usePlotWidth<HTMLDivElement>()
  const populationRef = useRef<HTMLDivElement>(null)
  const sampleRef = useRef<HTMLDivElement>(null)
  const plotRef = useRef<HTMLDivElement>(null)
  const testRowRef = useRef<HTMLElement>(null)
  const [geometry, setGeometry] = useState<OverlayGeometry | null>(null)

  const { config, settings, prepared } = state
  const def = distributions[config.model.family]
  const test = testOf(config)
  const target = targets[test.target]
  const spec = nullValueSpecOf(config)
  const alpha = alphaOf(settings)
  const B = state.summaries.length
  const running = isRunning(state)
  const phase = state.pending?.phase ?? null
  const inBatch = state.batch !== null
  const sample = useThrottledWhile(displayedSample(state), inBatch, BATCH_REFRESH_MS)
  const shown = useThrottledWhile(displayedReplica(state), inBatch, BATCH_REFRESH_MS)
  const statisticSymbol = STATISTIC_TEXT[test.statisticTex] ?? test.statisticTex
  const nullDensity = useMemo(() => nullDensityOf(prepared.nullDistribution), [prepared.nullDistribution])
  const bins = useMemo(() => statisticBinsOf(config, settings), [config, settings])
  const popGeometry = useMemo(() => populationGeometry(config.model, state.populationDomain), [config.model, state.populationDomain])
  const pendingStatistic = state.pending ? prepared.statistic(state.pending.stats) : null
  const h0True = nullIsTrue(config, settings)
  const theta = parameterOf(config)
  const sigma = config.model.family === 'normal' ? config.model.params.sigma : Number.NaN

  useLayoutEffect(() => {
    const column = columnRef.current
    const pop = populationRef.current
    const smp = sampleRef.current
    const plot = plotRef.current
    const row = testRowRef.current
    if (!column || !pop || !smp || !plot || !row) return
    const top = column.getBoundingClientRect().top
    const next: OverlayGeometry = {
      width,
      populationTop: pop.getBoundingClientRect().top - top,
      sampleTop: smp.getBoundingClientRect().top - top,
      plotTop: plot.getBoundingClientRect().top - top,
      formulaBottom: row.getBoundingClientRect().bottom - top,
      populationHeight: POPULATION_HEIGHT,
      sampleHeight: SAMPLE_HEIGHT,
      plotHeight: PLOT_HEIGHT,
    }
    setGeometry((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [width, state, columnRef])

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

  const testOptions: SelectOption[] = testsFor(config.model.family as TestFamily)
    .filter((t) => OFFERED_TESTS.has(t.id))
    .map((t) => ({ value: t.id, label: t.label, group: `Para ${targets[t.target].symbolText}` }))
  const alternativeOptions: SelectOption[] = ALTERNATIVES.map((a) => ({ value: a, label: alternativeLabel(test.target, a) }))
  const alphaText = formatPercent(alpha).replace(' ', '\\,').replace('%', '\\%')
  const formula = statisticTex(config.testId, prepared, shown?.replica.stats ?? null, sigma, alphaText)
  const exact = offersExactProbability(state) && state.showExactProbability ? exactRejectionProbability(state) : null
  const exactLabel = exactProbabilityLabel(config, settings)
  const note = testNote(config.testId)
  const sameUnits = sameUnitsAsX(config)

  return (
    <article className="vis vis-tests" aria-labelledby="vis04-title">
      <header className="vis-header">
        <h1 id="vis04-title" tabIndex={-1}>
          Tests de hipótesis
        </h1>
        <p className="vis-subtitle">
          Repetí el test con muchas muestras y mirá con qué frecuencia se rechaza H₀, sea verdadera o falsa.
        </p>
      </header>

      <div className="vis-setup">
        <Select
          id="family"
          label="Distribución de la población"
          value={config.model.family}
          options={familyOptions}
          onChange={(f) => controller.setFamily(f as TestFamily)}
        />
      </div>

      <div className="vis-column" ref={columnRef}>
        <PopulationSampleStages
          model={config.model}
          domain={state.populationDomain}
          width={width}
          populationHeight={POPULATION_HEIGHT}
          sampleHeight={SAMPLE_HEIGHT}
          populationRef={populationRef}
          sampleRef={sampleRef}
          onParam={controller.setParam}
          limits={PARAMETER_LIMITS}
          n={config.n}
          minN={test.minN}
          onN={controller.setN}
          sampleSizeNotice={state.sampleSizeNotice}
          observations={sample}
          discrete={def.measure === 'pmf'}
          estimateMarker={sameUnits && sample.length > 0 ? { value: mean(sample), label: config.model.family === 'bernoulli' ? 'p̂' : 'x̄' } : null}
          emptyMessage={B === 0 && !state.pending ? 'Generá una muestra para comenzar' : undefined}
          showAnimationCaption={!state.reducedMotion}
        />

        {/* Test: hipótesis, α y estadístico de la muestra */}
        <section ref={testRowRef} className="stage stage-estimator stage-test" aria-label="Test de la muestra">
          <div className="test-controls">
            <Select id="test" label="Test" value={config.testId} options={testOptions} onChange={controller.setTest} />
            <RangeSlider
              id="null-value"
              symbolTex={spec.symbolTex}
              label={spec.label}
              value={settings.nullValue}
              min={spec.min}
              max={spec.max}
              step={spec.step}
              format={(v) => formatNumber(v)}
              onChange={controller.setNullValue}
            />
            <Select
              id="alternative"
              label="Alternativa"
              value={settings.alternative}
              options={alternativeOptions}
              onChange={(a) => controller.setAlternative(a as Alternative)}
            />
            <StepSlider
              id="alpha"
              symbolTex="\alpha"
              label="Nivel de significación α"
              values={ALPHAS}
              value={alpha}
              format={(v) => formatPercent(v)}
              onChange={(v) => controller.setAlpha(CONFIDENCE_LEVELS.findIndex((l) => l.alpha === v))}
            />
          </div>
          <span className="test-hypotheses">
            <TeX tex={hypothesesTex(test.target, settings.alternative, settings.nullValue)} />
          </span>
          <span
            className={`estimator-formula test-formula${phase === 'computing' ? ' is-computing' : ''}${shown?.provisional ? ' is-provisional' : ''}`}
          >
            <TeX tex={formula} />
          </span>
        </section>

        {/* Estadísticos y rechazos */}
        <section className="stage" aria-labelledby="stage-statistic">
          <div className="stage-head">
            <h2 id="stage-statistic">Distribución del estadístico</h2>
            <span className="counter tabular">
              Muestras generadas: <strong>{formatInteger(B)}</strong>
            </span>
          </div>
          <div ref={plotRef}>
            <StatisticPlot
              domain={state.statisticDomain}
              statistics={state.statistics}
              nullDensity={nullDensity}
              region={prepared.region}
              statisticSymbol={statisticSymbol}
              bins={bins}
              width={width}
              height={PLOT_HEIGHT}
            />
          </div>
          <CoverageBar
            covered={state.rejected}
            total={B}
            level={alpha}
            labels={{ summary: 'Rechazan H₀', empty: 'Todavía no hay tests', nominal: `α = ${formatPercent(alpha)}` }}
            levelNote={test.levelKind === 'asymptotic' ? 'asintótico' : null}
            tones={['rejects', 'keeps']}
            reference={exact === null ? null : { value: exact, label: exactLabel }}
          />
          <p className="test-status">
            {h0True ? (
              <>
                <strong>H₀ es verdadera</strong> ({target.symbolText} = {formatNumber(theta)}): cada rechazo es un error de
                tipo I.
              </>
            ) : (
              <>
                <strong>H₀ es falsa</strong> ({target.symbolText} = {formatNumber(theta)}): cada rechazo es correcto; la
                proporción de rechazos estima la potencia.
              </>
            )}
          </p>
          {offersExactProbability(state) && (
            <div className="theory-row">
              <Checkbox id="show-exact" checked={state.showExactProbability} onChange={controller.setShowExactProbability}>
                Mostrar probabilidad exacta de rechazar
              </Checkbox>
            </div>
          )}
        </section>

        <AnimationOverlay
          controller={controller}
          pending={state.pending}
          pendingStatistic={pendingStatistic}
          rejects={state.pending ? prepared.rejects(state.pending.stats) : false}
          geometry={geometry}
          populationDomain={state.populationDomain}
          statisticDomain={state.statisticDomain}
          population={popGeometry}
          discrete={def.measure === 'pmf'}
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
            En cada repetición se extrae una muestra de tamaño n, se calcula el estadístico de prueba y se decide: si
            cae en la región de rechazo (sombreada), se rechaza H₀. La curva es la distribución del estadístico si H₀
            fuera verdadera; el área sombreada bajo ella es α.
          </p>
          <p>
            Si H₀ es verdadera, el histograma se parece a la curva y la proporción de rechazos se acerca a α: ésos son
            errores de tipo I. Si H₀ es falsa, el histograma se corre y la proporción de rechazos estima la potencia, la
            probabilidad de detectar que H₀ es falsa; los que no rechazan son errores de tipo II.
          </p>
          <p>
            Cambiar α, la alternativa o el valor de H₀ recalcula todos los tests sobre las mismas muestras, sin generar
            datos nuevos. En los tests unilaterales, H₀ incluye todo el lado opuesto a H₁ (por ejemplo, H₀: μ ≤ μ₀
            frente a H₁: μ &gt; μ₀).
          </p>
          {note && <p>{note}</p>}
        </div>
      </details>
    </article>
  )
}
