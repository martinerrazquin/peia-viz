import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Checkbox } from '../../components/controls/Checkbox'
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
import { sampleSizesFor } from '../../components/experiment/sampleSizes'
import { CoverageBar } from '../../components/intervals/CoverageBar'
import { IntervalStack } from '../../components/intervals/IntervalStack'
import { Math as TeX } from '../../components/math/Math'
import { usePlotWidth } from '../../components/plots/usePlotWidth'
import { distributions, withModel } from '../../core/distributions/registry'
import { targets } from '../../core/estimators/catalog'
import { formatInteger, formatNumber, formatPercent } from '../../core/format/number'
import { type IntervalFamily, intervalFamilies, proceduresFor } from '../../core/intervals/catalog'
import { CONFIDENCE_LEVELS } from '../../core/intervals/levels'
import { AnimationOverlay, type OverlayGeometry } from './AnimationOverlay'
import { MAX_INTERVALS, OFFERED_PROCEDURES, PARAMETER_LIMITS, STACK_ROWS } from './config'
import { intervalTex } from './formulas'
import {
  displayedReplica,
  displayedSample,
  exactLevel,
  intervalDomain,
  isRunning,
  levelOf,
  meanWidth,
  parameterOf,
  procedureOf,
  sameUnitsAsX,
  stackIntervals,
} from './state'
import { procedureNote } from './texts'
import { useIntervalsController } from './useIntervalsController'
import './confidence-intervals.css'

const familyOptions: SelectOption[] = intervalFamilies.map((f) => ({ value: f, label: distributions[f].name }))

const POPULATION_HEIGHT = 150
const SAMPLE_HEIGHT = 92
const STACK_HEIGHT = 330
const LEVELS = CONFIDENCE_LEVELS.map((l) => l.level)

/** VIS-02 · Intervalos de confianza (una población). */
export function ConfidenceIntervalsView() {
  const { controller, state } = useIntervalsController()
  const { ref: columnRef, width } = usePlotWidth<HTMLDivElement>()
  const populationRef = useRef<HTMLDivElement>(null)
  const sampleRef = useRef<HTMLDivElement>(null)
  const stackRef = useRef<HTMLDivElement>(null)
  const intervalRowRef = useRef<HTMLElement>(null)
  const [geometry, setGeometry] = useState<OverlayGeometry | null>(null)

  const { config, prepared } = state
  const def = distributions[config.model.family]
  const procedure = procedureOf(config)
  const target = targets[procedure.target]
  const parameter = parameterOf(config)
  const level = levelOf(state.levelIndex)
  const domain = intervalDomain(state)
  const B = state.summaries.length
  const running = isRunning(state)
  const phase = state.pending?.phase ?? null
  const sample = displayedSample(state)
  const shown = displayedReplica(state)
  const intervals = useMemo(() => stackIntervals(state), [state.summaries, state.prepared]) // eslint-disable-line react-hooks/exhaustive-deps
  const popGeometry = useMemo(
    () => populationGeometry(config.model, state.populationDomain),
    [config.model, state.populationDomain],
  )
  const pendingInterval = state.pending ? prepared.compute(state.pending.stats) : null
  const sigma = config.model.family === 'normal' ? config.model.params.sigma : Number.NaN
  const averageWidth = meanWidth(state)

  // Posiciones de los gráficos dentro de la columna, para la capa de animación.
  useLayoutEffect(() => {
    const column = columnRef.current
    const pop = populationRef.current
    const smp = sampleRef.current
    const stack = stackRef.current
    const row = intervalRowRef.current
    if (!column || !pop || !smp || !stack || !row) return
    const top = column.getBoundingClientRect().top
    const next: OverlayGeometry = {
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
  }, [width, state, columnRef])

  // Anuncio para lectores de pantalla sólo al detenerse.
  const last = state.lastCompleted ? prepared.compute(state.lastCompleted.stats) : null
  const lastCovers = last ? last.lower <= parameter && parameter <= last.upper : false
  const announcement =
    running || B === 0 || !last
      ? ''
      : [
          `Muestras generadas: ${formatInteger(B)}.`,
          `Último intervalo: de ${formatNumber(last.lower)} a ${formatNumber(last.upper)}; ${lastCovers ? 'contiene' : 'no contiene'} a ${target.symbolText}.`,
          `Contienen al parámetro: ${formatPercent(state.tally.covered / B)}.`,
          limitMessage(state, MAX_INTERVALS, 'intervalos') ?? '',
        ]
          .filter(Boolean)
          .join(' ')

  const procedureOptions: SelectOption[] = proceduresFor(config.model.family as IntervalFamily)
    .filter((p) => OFFERED_PROCEDURES.has(p.id))
    .map((p) => ({ value: p.id, label: p.label, group: `Para ${targets[p.target].symbolText}` }))
  const formulaTex = intervalTex(config.procedureId, prepared, shown?.replica.stats ?? null, sigma)
  const asymptotic = !procedure.exactCoverage
  const exact = asymptotic && state.showExactLevel ? exactLevel(state) : null
  const sameUnits = sameUnitsAsX(config)
  const estimateForMarker = shown?.replica.estimate
  const note = procedureNote(config.procedureId)

  return (
    <article className="vis vis-intervals" aria-labelledby="vis02-title">
      <header className="vis-header">
        <h1 id="vis02-title" tabIndex={-1}>
          Intervalos de confianza
        </h1>
        <p className="vis-subtitle">
          Repetí el muestreo y mirá qué proporción de los intervalos contiene al parámetro.
        </p>
      </header>

      <div className="vis-setup">
        <Select
          id="family"
          label="Distribución de la población"
          value={config.model.family}
          options={familyOptions}
          onChange={(f) => controller.setFamily(f as IntervalFamily)}
        />
      </div>

      <div className="vis-column" ref={columnRef}>
        {/* 1 · Población */}
        <section className="stage" aria-labelledby="stage-population">
          <div className="stage-head">
            <h2 id="stage-population">Población</h2>
            <span className="stage-formula">
              <TeX tex={withModel(config.model, (d, p) => d.texWithValues(p))} />
            </span>
            <div className="stage-controls">
              <ParameterSliders model={config.model} onChange={controller.setParam} limits={PARAMETER_LIMITS} />
            </div>
          </div>
          <div ref={populationRef}>
            <PopulationPlot model={config.model} domain={state.populationDomain} width={width} height={POPULATION_HEIGHT} />
          </div>
        </section>

        {/* 2 · Muestra */}
        <section className="stage" aria-labelledby="stage-sample">
          <div className="stage-head">
            <h2 id="stage-sample">Muestra actual</h2>
            <div className="stage-controls">
              <StepSlider
                id="sample-size"
                symbolTex="n"
                label="Tamaño muestral n"
                values={sampleSizesFor(procedure.minN)}
                value={config.n}
                format={(v) => formatInteger(v)}
                onChange={controller.setN}
              />
              {state.sampleSizeNotice && <span className="control-hint">{state.sampleSizeNotice}</span>}
            </div>
          </div>
          <div ref={sampleRef}>
            <SamplePlot
              domain={state.populationDomain}
              observations={sample}
              discrete={def.measure === 'pmf'}
              width={width}
              height={SAMPLE_HEIGHT}
              estimateMarker={
                sameUnits && estimateForMarker !== undefined && sample.length > 0
                  ? { value: estimateForMarker, label: procedure.estimateSymbol }
                  : null
              }
              emptyMessage={B === 0 && !state.pending ? 'Generá una muestra para comenzar' : undefined}
            />
          </div>
          {config.n > MAX_ANIMATED_OBSERVATIONS && !state.reducedMotion && (
            <p className="plot-caption">
              La animación muestra {MAX_ANIMATED_OBSERVATIONS} de las {formatInteger(config.n)} observaciones; el resto
              se incorpora sin animar. El cálculo usa siempre las {formatInteger(config.n)}.
            </p>
          )}
        </section>

        {/* 3 · Procedimiento, nivel e intervalo de la muestra */}
        <section
          ref={intervalRowRef}
          className="stage stage-estimator stage-interval"
          aria-label="Intervalo de confianza de la muestra"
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

        {/* 4 · Intervalos y cobertura */}
        <section className="stage" aria-labelledby="stage-intervals">
          <div className="stage-head">
            <h2 id="stage-intervals">Intervalos de confianza</h2>
            <span className="counter tabular">
              Muestras generadas: <strong>{formatInteger(B)}</strong>
            </span>
          </div>
          <div ref={stackRef}>
            <IntervalStack
              intervals={intervals}
              total={B}
              domain={domain}
              parameter={parameter}
              showParameter={state.showTrueValue}
              parameterSymbol={target.symbolText}
              width={width}
              height={STACK_HEIGHT}
              maxRows={STACK_ROWS}
              axisLabel={sameUnits ? undefined : target.symbolText}
              emptyMessage="Cada muestra va a agregar acá su intervalo."
            />
          </div>
          <CoverageBar
            covered={state.tally.covered}
            total={B}
            level={level.level}
            asymptotic={asymptotic}
            reference={exact === null ? null : { value: exact, label: 'nivel exacto' }}
          />
          <p className="interval-width tabular">
            {prepared.fixedWidth !== null ? (
              <>
                Ancho de cada intervalo: <strong>{formatNumber(prepared.fixedWidth)}</strong>
                <span className="interval-width-note"> (igual para todas las muestras)</span>
              </>
            ) : (
              <>
                Ancho medio de los intervalos: <strong>{averageWidth === null ? '—' : formatNumber(averageWidth)}</strong>
              </>
            )}
          </p>
          <div className="theory-row">
            <Checkbox id="show-true-value" checked={state.showTrueValue} onChange={controller.setShowTrueValue}>
              Mostrar valor verdadero ({target.symbolText})
            </Checkbox>
            {asymptotic && (
              <Checkbox id="show-exact-level" checked={state.showExactLevel} onChange={controller.setShowExactLevel}>
                Mostrar nivel exacto
              </Checkbox>
            )}
            {exact !== null && (
              <span className="theory-formula exact-level-formula">
                <TeX tex={`P_p\\big(p \\in IC\\big) = \\sum_{k=0}^{n} \\binom{n}{k} p^k (1-p)^{n-k}\\, \\mathbb{1}\\{p \\in IC(k)\\}`} />
                <span className="badge">exacto</span>
              </span>
            )}
          </div>
        </section>

        <AnimationOverlay
          controller={controller}
          pending={state.pending}
          pendingInterval={pendingInterval}
          geometry={geometry}
          populationDomain={state.populationDomain}
          intervalDomain={domain}
          population={popGeometry}
          discrete={def.measure === 'pmf'}
          sameUnits={sameUnits}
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
            En cada repetición se extrae una muestra de tamaño n de la población y, con ella, se calcula un intervalo
            de confianza con el procedimiento elegido. Cada fila del gráfico es el intervalo de una muestra distinta:
            los extremos cambian de muestra en muestra; el parámetro, no.
          </p>
          <p>
            El nivel de confianza 1 − α no es la probabilidad de que un intervalo ya calculado contenga al
            parámetro: ese intervalo lo contiene o no lo contiene. Es la proporción de intervalos que lo contendrían
            si se repitiera el procedimiento muchas veces. La barra de cobertura muestra esa proporción entre los
            intervalos generados.
          </p>
          <p>
            Al mover el nivel se recalculan todos los intervalos sobre las mismas muestras, sin generar datos nuevos:
            más confianza implica intervalos más anchos. Cambiar n, los parámetros o el procedimiento sí empieza de
            nuevo.
          </p>
          {note && <p>{note}</p>}
          {asymptotic && (
            <p>
              «Mostrar nivel exacto» agrega a la barra la probabilidad real de que este procedimiento contenga a p con
              el n y el p elegidos. Como el intervalo depende sólo del número de éxitos k, se calcula sin simular:
              es la suma de las probabilidades binomiales de los k cuyo intervalo contiene a p. La cobertura observada
              se acerca a ese valor, no necesariamente al nivel nominal.
            </p>
          )}
        </div>
      </details>
    </article>
  )
}
