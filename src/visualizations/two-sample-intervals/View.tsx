import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Select, type SelectOption } from '../../components/controls/Select'
import { StepSlider } from '../../components/controls/StepSlider'
import '../../components/controls/controls.css'
import { ExperimentPlayback } from '../../components/experiment/ExperimentPlayback'
import '../../components/experiment/experiment.css'
import { populationGeometry } from '../../components/experiment/geometry'
import { ParameterSliders } from '../../components/experiment/ParameterSliders'
import { PopulationPlot } from '../../components/experiment/PopulationPlot'
import { limitMessage, MAX_ANIMATED_OBSERVATIONS } from '../../components/experiment/runner'
import { SamplePlot } from '../../components/experiment/SamplePlot'
import { useThrottledWhile } from '../../components/experiment/useThrottledWhile'
import { sampleSizesFor } from '../../components/experiment/sampleSizes'
import { IntervalResults } from '../../components/intervals/IntervalResults'
import '../../components/intervals/intervals.css'
import { Math as TeX } from '../../components/math/Math'
import { usePlotWidth } from '../../components/plots/usePlotWidth'
import { distributions, type PopulationModel, withModel } from '../../core/distributions/registry'
import { mean } from '../../core/estimators/statistics'
import { formatInteger, formatNumber, formatPercent } from '../../core/format/number'
import { CONFIDENCE_LEVELS, levelNote } from '../../core/intervals/levels'
import { type TwoSampleFamily, twoSampleFamilies, twoSampleProceduresFor } from '../../core/intervals/twoSampleProcedures'
import type { Domain } from '../../core/plotting/domains'
import '../confidence-intervals/confidence-intervals.css'
import { AnimationOverlay, type OverlayGeometry } from './AnimationOverlay'
import { MAX_INTERVALS, PARAMETER_LIMITS, STACK_ROWS } from './config'
import type { TwoSampleController } from './controller'
import { exactLevelTex, twoSampleIntervalTex } from './formulas'
import {
  differenceOf,
  displayedReplica,
  displayedSamples,
  exactLevel,
  isRunning,
  levelOf,
  meanWidth,
  type PopulationIndex,
  procedureOf,
  stackIntervals,
} from './state'
import { exactLevelNote, procedureNote } from './texts'
import { useTwoSampleController } from './useTwoSampleController'
import './two-sample-intervals.css'

const familyOptions: SelectOption[] = twoSampleFamilies.map((f) => ({ value: f, label: distributions[f].name }))

const POPULATION_HEIGHT = 150
const SAMPLE_HEIGHT = 92
const STACK_HEIGHT = 330
const LEVELS = CONFIDENCE_LEVELS.map((l) => l.level)
const POPULATIONS: readonly PopulationIndex[] = [0, 1]
const BATCH_REFRESH_MS = 250

/** VIS-03 · Intervalos de confianza para dos poblaciones. */
export function TwoSampleIntervalsView() {
  const { controller, state } = useTwoSampleController()
  const { ref: columnRef, width } = usePlotWidth<HTMLDivElement>()
  const { ref: leftRef, width: leftWidth } = usePlotWidth<HTMLDivElement>(360)
  const { ref: rightRef, width: rightWidth } = usePlotWidth<HTMLDivElement>(360)
  const populationRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const
  const sampleRefs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const
  const stackRef = useRef<HTMLDivElement>(null)
  const intervalRowRef = useRef<HTMLElement>(null)
  const [geometry, setGeometry] = useState<OverlayGeometry | null>(null)

  const { config, prepared } = state
  const def = distributions[config.family]
  const discrete = def.measure === 'pmf'
  const procedure = procedureOf(config)
  const difference = differenceOf(config)
  const level = levelOf(state.levelIndex)
  const B = state.summaries.length
  const running = isRunning(state)
  const phase = state.pending?.phase ?? null
  // Durante un lote, las muestras y la fórmula se refrescan a lo sumo 4 veces por segundo: con n = 500 por
  // muestra, redibujarlas en cada bloque traba la página y no se alcanzan a leer.
  const inBatch = state.batch !== null
  const samples = useThrottledWhile(displayedSamples(state), inBatch, BATCH_REFRESH_MS)
  const shown = useThrottledWhile(displayedReplica(state), inBatch, BATCH_REFRESH_MS)
  const intervals = useMemo(() => stackIntervals(state), [state.summaries, state.prepared]) // eslint-disable-line react-hooks/exhaustive-deps
  // Las dos poblaciones comparten la escala vertical, para comparar sus densidades.
  const populations = useMemo(() => {
    const own = [
      populationGeometry(config.models[0], state.populationDomain),
      populationGeometry(config.models[1], state.populationDomain),
    ] as const
    const yTop = Math.max(own[0].yTop, own[1].yTop)
    return [
      { ...own[0], yTop },
      { ...own[1], yTop },
    ] as const
  }, [config.models, state.populationDomain])
  const pendingInterval = state.pending ? prepared.compute(state.pending.stats) : null
  const widths = [leftWidth, rightWidth] as const

  // Posiciones de los gráficos, para la capa de animación.
  useLayoutEffect(() => {
    const outer = columnRef.current
    const stack = stackRef.current
    const row = intervalRowRef.current
    const columns = [leftRef.current, rightRef.current]
    if (!outer || !stack || !row || columns.some((c) => !c)) return
    const box = outer.getBoundingClientRect()
    const column = (i: 0 | 1) => {
      const pop = populationRefs[i].current
      const smp = sampleRefs[i].current
      const col = columns[i] as HTMLDivElement
      return {
        offsetX: col.getBoundingClientRect().left - box.left,
        width: widths[i],
        populationTop: (pop?.getBoundingClientRect().top ?? 0) - box.top,
        sampleTop: (smp?.getBoundingClientRect().top ?? 0) - box.top,
        populationHeight: POPULATION_HEIGHT,
        sampleHeight: SAMPLE_HEIGHT,
      }
    }
    const next: OverlayGeometry = {
      width,
      columns: [column(0), column(1)],
      stackTop: stack.getBoundingClientRect().top - box.top,
      stackHeight: STACK_HEIGHT,
      formulaBottom: row.getBoundingClientRect().bottom - box.top,
    }
    setGeometry((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [width, leftWidth, rightWidth, state, columnRef, leftRef, rightRef]) // eslint-disable-line react-hooks/exhaustive-deps

  // Anuncio para lectores de pantalla sólo al detenerse.
  const last = state.lastCompleted ? prepared.compute(state.lastCompleted.stats) : null
  const lastCovers = last ? last.lower <= difference && difference <= last.upper : false
  const announcement =
    running || B === 0 || !last
      ? ''
      : [
          `Muestras generadas: ${formatInteger(B)}.`,
          `Último intervalo: de ${formatNumber(last.lower)} a ${formatNumber(last.upper)}; ${lastCovers ? 'contiene' : 'no contiene'} a ${procedure.differenceSymbol}.`,
          `Contienen al parámetro: ${formatPercent(state.tally.covered / B)}.`,
          limitMessage(state, MAX_INTERVALS, 'intervalos') ?? '',
        ]
          .filter(Boolean)
          .join(' ')

  const procedureOptions: SelectOption[] = twoSampleProceduresFor(config.family).map((p) => ({ value: p.id, label: p.label }))
  const formulaTex = twoSampleIntervalTex(config.procedureId, prepared, shown?.replica.stats ?? null)
  const nominalNote = levelNote(procedure.levelKind)
  const exact = nominalNote !== null && state.showExactLevel ? exactLevel(state) : null
  const note = procedureNote(config.procedureId)
  const largestN = Math.max(...config.sizes)

  return (
    <article className="vis vis-intervals vis-two-sample" aria-labelledby="vis03-title">
      <header className="vis-header">
        <h1 id="vis03-title" tabIndex={-1}>
          Intervalos de confianza para dos poblaciones
        </h1>
        <p className="vis-subtitle">
          Tomá una muestra de cada población, calculá un intervalo para la diferencia y mirá qué proporción de los
          intervalos la contiene.
        </p>
      </header>

      <div className="vis-setup">
        <Select
          id="family"
          label="Distribución de las poblaciones"
          value={config.family}
          options={familyOptions}
          onChange={(f) => controller.setFamily(f as TwoSampleFamily)}
        />
      </div>

      <div className="vis-column" ref={columnRef}>
        <div className="two-populations">
          {POPULATIONS.map((i) => (
            <PopulationColumn
              key={i}
              index={i}
              columnRef={i === 0 ? leftRef : rightRef}
              populationRef={populationRefs[i]}
              sampleRef={sampleRefs[i]}
              controller={controller}
              model={config.models[i]}
              n={config.sizes[i]}
              minN={procedure.minN}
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

        {/* Procedimiento, nivel e intervalo de la réplica */}
        <section
          ref={intervalRowRef}
          className="stage stage-estimator stage-interval"
          aria-label="Intervalo de confianza para la diferencia"
        >
          <div className="interval-controls">
            <Select
              id="procedure"
              label="Intervalo"
              value={config.procedureId}
              options={procedureOptions}
              onChange={controller.setProcedure}
            />
            <StepSlider
              id="level"
              symbolTex="1-\alpha"
              label="Nivel de confianza 1 − α"
              values={LEVELS}
              value={level.level}
              format={(v) => formatPercent(v)}
              onChange={(v) => controller.setLevel(LEVELS.indexOf(v))}
            />
          </div>
          <span
            className={`estimator-formula interval-formula${phase === 'computing' ? ' is-computing' : ''}${shown?.provisional ? ' is-provisional' : ''}`}
          >
            <TeX tex={formulaTex} />
          </span>
        </section>

        <IntervalResults
          stackRef={stackRef}
          intervals={intervals}
          total={B}
          covered={state.tally.covered}
          domain={state.differenceDomain}
          parameter={difference}
          parameterSymbol={procedure.differenceSymbol}
          width={width}
          height={STACK_HEIGHT}
          maxRows={STACK_ROWS}
          axisLabel={procedure.differenceSymbol}
          level={level.level}
          levelNote={nominalNote}
          fixedWidth={null}
          averageWidth={meanWidth(state)}
          showTrueValue={state.showTrueValue}
          onShowTrueValue={controller.setShowTrueValue}
          showExactLevel={state.showExactLevel}
          onShowExactLevel={controller.setShowExactLevel}
          exactLevel={exact}
          exactLevelTex={exactLevelTex(config.family)}
        />

        <AnimationOverlay
          controller={controller}
          pending={state.pending}
          pendingInterval={pendingInterval}
          geometry={geometry}
          populationDomain={state.populationDomain}
          differenceDomain={state.differenceDomain}
          populations={populations}
          discrete={discrete}
          reducedMotion={state.reducedMotion}
        />
      </div>

      <ExperimentPlayback run={state} actions={controller} maxResults={MAX_INTERVALS} resultNoun="intervalos" />
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>

      <details className="explanation">
        <summary>¿Qué estoy observando?</summary>
        <div className="explanation-body">
          <p>
            En cada repetición se extrae una muestra de cada población, de tamaños n₁ y n₂, independientes entre sí. Con
            las dos se calcula un intervalo de confianza para la diferencia {procedure.differenceSymbol}. Cada fila del
            gráfico es el intervalo de un par de muestras distinto: los extremos cambian de réplica en réplica; la
            diferencia verdadera, no.
          </p>
          <p>
            El nivel 1 − α es la proporción de intervalos que contendrían a la diferencia si se repitiera el
            procedimiento muchas veces; la barra de cobertura muestra esa proporción entre los intervalos generados. Al
            mover el nivel se recalculan los mismos intervalos, sin generar datos nuevos. Cambiar las poblaciones, los
            tamaños o el procedimiento sí empieza de nuevo.
          </p>
          <p>
            El eje de los intervalos no depende de n₁ ni de n₂: al agrandar las muestras se ve cómo se angostan.
          </p>
          {note && <p>{note}</p>}
          {nominalNote !== null && <p>{exactLevelNote(config.family)}</p>}
        </div>
      </details>
    </article>
  )
}

interface PopulationColumnProps {
  index: PopulationIndex
  columnRef: React.Ref<HTMLDivElement>
  populationRef: React.Ref<HTMLDivElement>
  sampleRef: React.Ref<HTMLDivElement>
  controller: TwoSampleController
  model: PopulationModel
  n: number
  minN: number
  domain: Domain
  yTop: number
  width: number
  discrete: boolean
  observations: readonly number[]
  estimateSymbol: string
  emptyMessage?: string
}

/** Una columna: población con sus parámetros y su muestra con su n. */
function PopulationColumn(props: PopulationColumnProps) {
  const { index, controller, model, n, domain, width, observations } = props
  const k = (index + 1) as 1 | 2
  const tex = withModel(model, (d, p) => d.texWithValues(p)).replace(/^X /, `X_${k} `)
  return (
    <div className="population-column" ref={props.columnRef}>
      <section className="stage" aria-labelledby={`stage-population-${k}`}>
        <div className="stage-head">
          <h2 id={`stage-population-${k}`}>Población {k}</h2>
          <span className="stage-formula">
            <TeX tex={tex} />
          </span>
        </div>
        <div className="stage-controls column-controls">
          <ParameterSliders
            model={model}
            idPrefix={`param${k}`}
            population={k}
            limits={PARAMETER_LIMITS}
            onChange={(id, v) => controller.setParam(index, id, v)}
          />
        </div>
        <div ref={props.populationRef}>
          <PopulationPlot model={model} domain={domain} yTop={props.yTop} width={width} height={POPULATION_HEIGHT} />
        </div>
      </section>
      <section className="stage" aria-labelledby={`stage-sample-${k}`}>
        <div className="stage-head">
          <h2 id={`stage-sample-${k}`}>Muestra {k}</h2>
          <div className="stage-controls">
            <StepSlider
              id={`sample-size-${k}`}
              symbolTex={`n_${k}`}
              label={`Tamaño de la muestra ${k}`}
              values={sampleSizesFor(props.minN)}
              value={n}
              format={(v) => formatInteger(v)}
              onChange={(v) => controller.setN(index, v)}
            />
          </div>
        </div>
        <div ref={props.sampleRef}>
          <SamplePlot
            domain={domain}
            observations={observations}
            discrete={props.discrete}
            width={width}
            height={SAMPLE_HEIGHT}
            estimateMarker={observations.length > 0 ? { value: mean(observations), label: props.estimateSymbol } : null}
            emptyMessage={props.emptyMessage}
          />
        </div>
      </section>
    </div>
  )
}
