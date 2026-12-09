import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Checkbox } from '../../components/controls/Checkbox'
import { Select, type SelectOption } from '../../components/controls/Select'
import { ActionButton, PlaybackControls } from '../../components/controls/PlaybackControls'
import { RangeSlider } from '../../components/controls/RangeSlider'
import { StepSlider } from '../../components/controls/StepSlider'
import '../../components/controls/controls.css'
import { Math as TeX } from '../../components/math/Math'
import { usePlotWidth } from '../../components/plots/usePlotWidth'
import { distributions, type Family, familyOrder, withModel } from '../../core/distributions/registry'
import { estimatorsFor, targets, trueValue } from '../../core/estimators/catalog'
import { spreadHint } from '../../core/estimators/spread'
import { formatInteger, formatNumber, texNumber } from '../../core/format/number'
import { estimatorDomain } from '../../core/plotting/domains'
import { AnimationOverlay, type OverlayGeometry } from './AnimationOverlay'
import { AGGREGATE_THRESHOLD, BATCH_SIZES, MAX_ANIMATED_OBSERVATIONS, MAX_ESTIMATES, sampleSizesFor, SPEEDS, type Speed } from './config'
import { populationGeometry } from './plots/geometry'
import { PopulationPlot } from './plots/PopulationPlot'
import { SamplePlot } from './plots/SamplePlot'
import { SamplingDistributionPlot } from './plots/SamplingDistributionPlot'
import {
  canStartBatch,
  canStep,
  displayedEstimate,
  displayedSample,
  estimatorOf,
  hasApproximationToggle,
  isRunning,
  references,
} from './state'
import { estimatorNote } from './texts'
import { useSamplingController } from './useSamplingController'
import './sampling-distributions.css'

const familyOptions: SelectOption[] = familyOrder.map((f) => ({ value: f, label: distributions[f].name }))

const POPULATION_HEIGHT = 150
const SAMPLE_HEIGHT = 92
const DISTRIBUTION_HEIGHT = 210

/** VIS-01 · Distribuciones muestrales. */
export function SamplingDistributionsView() {
  const { controller, state } = useSamplingController()
  const { ref: columnRef, width } = usePlotWidth<HTMLDivElement>()
  const populationRef = useRef<HTMLDivElement>(null)
  const sampleRef = useRef<HTMLDivElement>(null)
  const distributionRef = useRef<HTMLDivElement>(null)
  const formulaRef = useRef<HTMLSpanElement>(null)
  const [geometry, setGeometry] = useState<OverlayGeometry | null>(null)

  const { config } = state
  const def = distributions[config.model.family]
  const estimator = estimatorOf(config)
  const target = targets[estimator.target]
  const refs = useMemo(() => references(state), [state.config]) // eslint-disable-line react-hooks/exhaustive-deps
  const popGeometry = useMemo(() => populationGeometry(config.model, state.axes.population), [config.model, state.axes.population])
  const estDomain = estimatorDomain(state.axes)
  const sample = displayedSample(state)
  const estimate = displayedEstimate(state)
  const B = state.estimates.length
  const running = isRunning(state)
  const phase = state.pending?.phase ?? null

  // Posiciones de los gráficos dentro de la columna, para la capa de animación.
  useLayoutEffect(() => {
    const column = columnRef.current
    const pop = populationRef.current
    const smp = sampleRef.current
    const dist = distributionRef.current
    const formula = formulaRef.current
    if (!column || !pop || !smp || !dist || !formula) return
    const top = column.getBoundingClientRect().top
    const f = formula.getBoundingClientRect()
    const next: OverlayGeometry = {
      width,
      populationTop: pop.getBoundingClientRect().top - top,
      sampleTop: smp.getBoundingClientRect().top - top,
      distributionTop: dist.getBoundingClientRect().top - top,
      formulaY: f.top - top + f.height / 2,
      populationHeight: POPULATION_HEIGHT,
      sampleHeight: SAMPLE_HEIGHT,
      distributionHeight: DISTRIBUTION_HEIGHT,
    }
    setGeometry((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [width, state, columnRef])

  // Anuncio para lectores de pantalla sólo al detenerse (vacío durante Play: sin anuncios continuos).
  const lastEstimate = state.lastCompleted?.estimate
  const limitMessage = state.limitReached
    ? `${state.limitNotice ? `${state.limitNotice} ` : ''}Se alcanzó el límite de ${formatInteger(MAX_ESTIMATES)} estimaciones. Reiniciá para continuar.`
    : null
  const announcement =
    running || B === 0
      ? ''
      : [
          `Muestras generadas: ${formatInteger(B)}.`,
          lastEstimate !== undefined ? `Última estimación: ${formatNumber(lastEstimate)}.` : '',
          limitMessage ?? '',
        ]
          .filter(Boolean)
          .join(' ')
  const batch = state.batch
  const playbackStatus = batch
    ? state.paused
      ? `Lote en pausa: ${formatInteger(batch.done)} de ${formatInteger(batch.total)}. «Reanudar» lo completa.`
      : `Agregando muestras: ${formatInteger(batch.done)} de ${formatInteger(batch.total)}…`
    : (limitMessage ?? undefined)

  const formulaTex = `${estimator.formulaTex} = ${estimate ? texNumber(estimate.value) : '\\text{—}'}`
  const markEstimateOnSample = target.sameUnitsAsX && estimate !== null && sample.length > 0
  const exact = refs.exact
  const approx = refs.approximation
  const showApproxToggle = hasApproximationToggle(state)
  const estimatorOptions: SelectOption[] = estimatorsFor(config.model.family).map((e) => ({
    value: e.id,
    label: e.label,
    group: targets[e.target].groupLabel,
  }))
  const note = estimatorNote(config.model.family, config.estimatorId)

  return (
    <article className="vis" aria-labelledby="vis01-title">
      <header className="vis-header">
        <h1 id="vis01-title" tabIndex={-1}>Distribuciones muestrales</h1>
        <p className="vis-subtitle">Observá cómo distintas muestras producen distintas estimaciones.</p>
      </header>

      {/* Selector fijo arriba: no se desplaza al cambiar de distribución o de parámetros. */}
      <div className="vis-setup">
        <Select
          id="family"
          label="Distribución de la población"
          value={config.model.family}
          options={familyOptions}
          onChange={(f) => controller.setFamily(f as Family)}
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
              {withModel(config.model, (d, params) =>
                d.parameters.map((p) => (
                  <RangeSlider
                    key={p.id}
                    id={`param-${p.id}`}
                    symbolTex={p.symbolTex}
                    label={p.label}
                    value={params[p.id] as number}
                    min={p.min}
                    max={p.max}
                    step={p.step}
                    format={(v) => formatNumber(v)}
                    onChange={(v) => controller.setParam(p.id, v)}
                  />
                )),
              )}
            </div>
          </div>
          <div ref={populationRef}>
            <PopulationPlot model={config.model} domain={state.axes.population} width={width} height={POPULATION_HEIGHT} />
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
                values={sampleSizesFor(estimator.minN)}
                value={config.n}
                format={(v) => formatInteger(v)}
                onChange={controller.setN}
              />
              {state.sampleSizeNotice && <span className="control-hint">{state.sampleSizeNotice}</span>}
            </div>
          </div>
          <div ref={sampleRef}>
            <SamplePlot
              domain={state.axes.population}
              observations={sample}
              discrete={def.measure === 'pmf'}
              width={width}
              height={SAMPLE_HEIGHT}
              estimateMarker={markEstimateOnSample ? { value: estimate.value, label: estimator.symbolText } : null}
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

        {/* 3 · Estimador */}
        <section className="stage stage-estimator" aria-label="Estimador">
          <Select
            id="estimator"
            label="Estimador"
            value={config.estimatorId}
            options={estimatorOptions}
            onChange={controller.setEstimator}
          />
          <span
            ref={formulaRef}
            className={`estimator-formula${phase === 'computing' ? ' is-computing' : ''}${estimate?.provisional ? ' is-provisional' : ''}`}
          >
            <TeX tex={formulaTex} />
          </span>
        </section>

        {/* 4 · Distribución muestral */}
        <section className="stage" aria-labelledby="stage-distribution">
          <div className="stage-head">
            <h2 id="stage-distribution">Distribución muestral</h2>
            <span className="counter tabular">
              Muestras generadas: <strong>{formatInteger(B)}</strong>
            </span>
          </div>
          <div ref={distributionRef}>
            <SamplingDistributionPlot
              domain={estDomain}
              estimates={state.estimates}
              lattice={estimator.lattice ? { keys: state.keys, n: config.n } : null}
              spread={spreadHint(config.model, estimator, config.n)}
              reference={state.showTheory ? exact : null}
              approximation={state.showApproximation ? approx : null}
              trueValue={state.showTrueValue ? trueValue(config.model, estimator.target) : null}
              targetSymbol={target.symbolText}
              width={width}
              height={DISTRIBUTION_HEIGHT}
              aggregateThreshold={AGGREGATE_THRESHOLD}
            />
          </div>
          <div className="theory-row">
            <Checkbox id="show-true-value" checked={state.showTrueValue} onChange={controller.setShowTrueValue}>
              Mostrar valor verdadero ({target.symbolText})
            </Checkbox>
            {exact && (
              <Checkbox id="show-theory" checked={state.showTheory} onChange={controller.setShowTheory}>
                Mostrar distribución teórica
              </Checkbox>
            )}
            {exact && state.showTheory && (
              <span className="theory-formula">
                <TeX tex={exact.tex} /> <span className="badge">exacta</span>
              </span>
            )}
            {showApproxToggle && (
              <Checkbox
                id="show-approximation"
                checked={state.showApproximation}
                onChange={controller.setShowApproximation}
                disabled={!approx}
                disabledReason="Con p = 0 o p = 1 la varianza es 0: no hay aproximación normal."
              >
                Aproximación normal (TCL)
              </Checkbox>
            )}
            {approx && state.showApproximation && (
              <span className="theory-formula">
                <TeX tex={approx.tex} /> <span className="badge">aproximada</span>
              </span>
            )}
          </div>
        </section>

        <AnimationOverlay
          controller={controller}
          pending={state.pending}
          geometry={geometry}
          populationDomain={state.axes.population}
          estimatorDomain={estDomain}
          population={popGeometry}
          discrete={def.measure === 'pmf'}
          sameUnits={target.sameUnitsAsX}
          reducedMotion={state.reducedMotion}
        />
      </div>

      <div className="playback-bar">
        <PlaybackControls
          running={running}
          paused={state.paused}
          canPlay={!state.limitReached}
          canStep={canStep(state)}
          stepLabel="Una muestra"
          onTogglePlay={controller.togglePlay}
          onStep={controller.step}
          onReset={controller.reset}
          speeds={SPEEDS}
          speed={state.speed}
          onSpeed={(s) => controller.setSpeed(s as Speed)}
          formatSpeed={(s) => `${formatNumber(s)}×`}
          status={playbackStatus}
        >
          {BATCH_SIZES.map((size) => (
            <ActionButton key={size} onClick={() => controller.addBatch(size)} disabled={!canStartBatch(state)}>
              +{formatInteger(size)} muestras
            </ActionButton>
          ))}
        </PlaybackControls>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>

      <details className="explanation">
        <summary>¿Qué estoy observando?</summary>
        <div className="explanation-body">
          <p>
            En cada repetición se extraen n observaciones independientes de la población y se aplica el estimador
            seleccionado. El resultado es una estimación. Cada punto del gráfico inferior representa una muestra
            completa, no una observación individual. Si repetís muchas veces el procedimiento con la misma
            configuración, las estimaciones se acumulan y aproximan la distribución muestral del estimador. Cambiar n
            modifica la distribución que estamos aproximando; generar más muestras sólo permite verla con mayor
            detalle.
          </p>
          <p>
            La curva teórica es una referencia calculada bajo el modelo seleccionado; no se obtiene de la muestra
            actual. La línea vertical representa el parámetro verdadero, conocido en la simulación.
          </p>
          {note && <p>{note}</p>}
        </div>
      </details>
    </article>
  )
}
