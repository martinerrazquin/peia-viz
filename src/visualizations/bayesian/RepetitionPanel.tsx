import { type Dispatch, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { StepSlider } from '../../components/controls/StepSlider'
import { ExperimentPlayback } from '../../components/experiment/ExperimentPlayback'
import { populationGeometry } from '../../components/experiment/geometry'
import { PopulationSampleStages } from '../../components/experiment/PopulationSampleStages'
import { limitMessage } from '../../components/experiment/runner'
import { BATCH_REFRESH_MS, useThrottledWhile } from '../../components/experiment/useThrottledWhile'
import { IntervalResults } from '../../components/intervals/IntervalResults'
import '../../components/intervals/intervals.css'
import { Math as TeX } from '../../components/math/Math'
import { usePlotWidth } from '../../components/plots/usePlotWidth'
import type { ConjugateModel } from '../../core/bayes/conjugate'
import { distributions } from '../../core/distributions/registry'
import { formatInteger, formatNumber, formatPercent } from '../../core/format/number'
import '../confidence-intervals/confidence-intervals.css'
import { LEVELS, PARAMETER_LIMITS } from './config'
import { credibleTex } from './formulas'
import { PriorStage } from './PriorStage'
import {
  displayedReplica,
  displayedSample,
  exactCoverage,
  isRunning,
  MAX_REPLICAS,
  meanWidth,
  type RepetitionController,
  type RepetitionState,
  STACK_ROWS,
  stackIntervals,
} from './repetition'
import { type RepetitionGeometry, RepetitionOverlay } from './RepetitionOverlay'
import { levelOf, parameterDomainOf, populationDomainOf, trueParameter, type UpdateAction, type UpdateState } from './state'
import { EXACT_COVERAGE_TEX, PARAMETER_SYMBOL } from './texts'

const POPULATION_HEIGHT = 140
const SAMPLE_HEIGHT = 92
const STACK_HEIGHT = 330

interface RepetitionPanelProps {
  shared: UpdateState
  dispatch: Dispatch<UpdateAction>
  model: ConjugateModel
  controller: RepetitionController
  state: RepetitionState
}

/** Modo repetición: muchas muestras de tamaño n, cada una con su intervalo de credibilidad. */
export function RepetitionPanel({ shared, dispatch, model, controller, state }: RepetitionPanelProps) {
  const { ref: columnRef, width } = usePlotWidth<HTMLDivElement>()
  const populationRef = useRef<HTMLDivElement>(null)
  const sampleRef = useRef<HTMLDivElement>(null)
  const stackRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLElement>(null)
  const [geometry, setGeometry] = useState<RepetitionGeometry | null>(null)

  const { family, population } = shared
  const { config, prepared } = state
  const def = distributions[population.family]
  const symbol = PARAMETER_SYMBOL[family]
  const truth = trueParameter(population)
  const level = levelOf(state.levelIndex)
  const B = state.summaries.length
  const running = isRunning(state)
  const phase = state.pending?.phase ?? null
  const inBatch = state.batch !== null
  const sample = useThrottledWhile(displayedSample(state), inBatch, BATCH_REFRESH_MS)
  const shown = useThrottledWhile(displayedReplica(state), inBatch, BATCH_REFRESH_MS)
  const populationDomain = useMemo(() => populationDomainOf(population), [population])
  const parameterDomain = useMemo(() => parameterDomainOf(shared), [shared.family, shared.hyper, shared.population]) // eslint-disable-line react-hooks/exhaustive-deps
  const popGeometry = useMemo(() => populationGeometry(population, populationDomain), [population, populationDomain])
  const intervals = useMemo(() => stackIntervals(state), [state.summaries, state.prepared]) // eslint-disable-line react-hooks/exhaustive-deps
  const pendingInterval = state.pending ? prepared.compute(state.pending.stats) : null
  const shownInterval = shown ? prepared.compute(shown.replica.stats) : null
  // En el modelo normal el ancho del posterior no depende de la muestra.
  const anyInterval = prepared.compute({ n: config.n, sum: 0 })
  const fixedWidth = family === 'normal' ? anyInterval.upper - anyInterval.lower : null
  const exact = useMemo(
    () => (state.showExactCoverage ? exactCoverage(state) : null),
    [state.showExactCoverage, state.prepared, state.config], // eslint-disable-line react-hooks/exhaustive-deps
  )

  useLayoutEffect(() => {
    const column = columnRef.current
    const pop = populationRef.current
    const smp = sampleRef.current
    const stack = stackRef.current
    const row = rowRef.current
    if (!column || !pop || !smp || !stack || !row) return
    const top = column.getBoundingClientRect().top
    const next: RepetitionGeometry = {
      width,
      populationTop: pop.getBoundingClientRect().top - top,
      sampleTop: smp.getBoundingClientRect().top - top,
      stackTop: stack.getBoundingClientRect().top - top,
      formulaBottom: row.getBoundingClientRect().bottom - top,
      populationHeight: POPULATION_HEIGHT,
      sampleHeight: SAMPLE_HEIGHT,
      stackHeight: STACK_HEIGHT,
    }
    setGeometry((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [width, state, shared, columnRef])

  const last = state.lastCompleted ? prepared.compute(state.lastCompleted.stats) : null
  const lastCovers = last ? last.lower <= truth && truth <= last.upper : false
  const announcement =
    running || B === 0 || !last
      ? ''
      : [
          `Muestras generadas: ${formatInteger(B)}.`,
          `Último intervalo de credibilidad: de ${formatNumber(last.lower)} a ${formatNumber(last.upper)}; ${lastCovers ? 'contiene' : 'no contiene'} a ${symbol.text}.`,
          `Contienen al parámetro: ${formatPercent(state.tally.covered / B)}.`,
          limitMessage(state, MAX_REPLICAS, 'intervalos') ?? '',
        ]
          .filter(Boolean)
          .join(' ')

  return (
    <>
      <div className="vis-column" ref={columnRef}>
        <PriorStage family={family} hyper={shared.hyper} model={model} dispatch={dispatch} />

        <PopulationSampleStages
          model={population}
          domain={populationDomain}
          width={width}
          populationHeight={POPULATION_HEIGHT}
          sampleHeight={SAMPLE_HEIGHT}
          populationRef={populationRef}
          sampleRef={sampleRef}
          onParam={(id, value) => dispatch({ type: 'param', id, value })}
          limits={PARAMETER_LIMITS}
          n={config.n}
          minN={1}
          onN={controller.setN}
          observations={sample}
          discrete={def.measure === 'pmf'}
          emptyMessage={B === 0 && !state.pending ? 'Generá una muestra para comenzar' : undefined}
          showAnimationCaption={!state.reducedMotion}
        />

        <section ref={rowRef} className="stage stage-estimator stage-interval" aria-label="Intervalo de credibilidad de la muestra">
          <div className="interval-controls">
            <StepSlider
              id="level"
              symbolTex="1-\alpha"
              label="Nivel de credibilidad 1 − α"
              values={LEVELS}
              value={level.level}
              format={(v) => formatPercent(v)}
              onChange={(v) => dispatch({ type: 'level', index: LEVELS.indexOf(v) })}
            />
          </div>
          <span
            className={`estimator-formula interval-formula${phase === 'computing' ? ' is-computing' : ''}${shown?.provisional ? ' is-provisional' : ''}`}
          >
            <TeX tex={credibleTex(model, shown?.replica.stats ?? null, shownInterval, level.level)} />
          </span>
        </section>

        <IntervalResults
          stackRef={stackRef}
          intervals={intervals}
          total={B}
          covered={state.tally.covered}
          domain={parameterDomain}
          parameter={truth}
          parameterSymbol={symbol.text}
          width={width}
          height={STACK_HEIGHT}
          maxRows={STACK_ROWS}
          axisLabel={symbol.text}
          level={level.level}
          levelNote={null}
          offersExactLevel
          fixedWidth={fixedWidth}
          averageWidth={meanWidth(state)}
          showTrueValue={state.showTrueValue}
          onShowTrueValue={controller.setShowTrueValue}
          showExactLevel={state.showExactCoverage}
          onShowExactLevel={controller.setShowExactCoverage}
          exactLevel={exact}
          exactLevelTex={EXACT_COVERAGE_TEX[family]}
          texts={{
            title: 'Intervalos de credibilidad',
            exactToggle: 'Mostrar cobertura exacta',
            exactReference: 'cobertura exacta',
            nominal: `credibilidad ${formatPercent(level.level)}`,
          }}
        />

        <RepetitionOverlay
          controller={controller}
          pending={state.pending}
          pendingInterval={pendingInterval}
          geometry={geometry}
          populationDomain={populationDomain}
          parameterDomain={parameterDomain}
          population={popGeometry}
          discrete={def.measure === 'pmf'}
          reducedMotion={state.reducedMotion}
        />
      </div>

      <ExperimentPlayback run={state} actions={controller} maxResults={MAX_REPLICAS} resultNoun="intervalos" />
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>

      <details className="explanation">
        <summary>¿Qué estoy observando?</summary>
        <div className="explanation-body">
          <p>
            Cada repetición extrae una muestra de tamaño n de la población, la combina con la misma prior y calcula el
            intervalo de credibilidad del posterior. Cada fila de la pila es el intervalo de una muestra distinta.
          </p>
          <p>
            La credibilidad es una probabilidad sobre {symbol.text} dados los datos, según el posterior. La barra mide
            otra cosa: con qué frecuencia el intervalo contiene al valor verdadero cuando se repite el muestreo (su
            cobertura frecuentista). Si la prior está bien centrada o n es grande, las dos se parecen; con una prior
            informativa equivocada y n chico, la cobertura puede quedar bastante por debajo de la credibilidad.
          </p>
          <p>
            «Mostrar cobertura exacta» agrega a la barra esa probabilidad calculada sin simular, para el {symbol.text}{' '}
            elegido. Mover el nivel recalcula todos los intervalos sobre las mismas muestras; cambiar n, la población o
            la prior empieza de nuevo.
          </p>
        </div>
      </details>
    </>
  )
}
