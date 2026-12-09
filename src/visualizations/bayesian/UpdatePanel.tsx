import { type Dispatch, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { prefersReducedMotion, useTweenedVector } from '../../components/animation/useTweened'
import { PosteriorPlot } from '../../components/bayes/PosteriorPlot'
import { Checkbox } from '../../components/controls/Checkbox'
import { ActionButton, PauseIcon, PlayIcon, SpeedSelector } from '../../components/controls/PlaybackControls'
import { StepSlider } from '../../components/controls/StepSlider'
import { populationGeometry } from '../../components/experiment/geometry'
import { type Speed, SPEEDS } from '../../components/experiment/runner'
import { ParameterSliders } from '../../components/experiment/ParameterSliders'
import { PopulationPlot } from '../../components/experiment/PopulationPlot'
import { SamplePlot } from '../../components/experiment/SamplePlot'
import type { SamplingGeometry } from '../../components/experiment/SamplingParticles'
import { Math as TeX } from '../../components/math/Math'
import { usePlotWidth } from '../../components/plots/usePlotWidth'
import { maximumLikelihood, normalizedLikelihood, posteriorOf } from '../../core/bayes/conjugate'
import { distributionText } from '../../core/bayes/describe'
import { equalTailInterval, meanOf, modeOf } from '../../core/bayes/distribution'
import { distributions, withModel } from '../../core/distributions/registry'
import { formatNumber, formatPercent } from '../../core/format/number'
import { browserRandom } from '../../core/random/random'
import { sampleIID } from '../../core/sampling/sample'
import { BATCH_OBSERVATIONS, type DisplayToggle, LEVELS, MAX_OBSERVATIONS, MORPH_MS, PARAMETER_LIMITS, PLAY_PAUSE_MS, PLAY_STEP_MS } from './config'
import { FallingObservations } from './FallingObservations'
import { dataText, detailTex, updateTex } from './formulas'
import { PriorStage } from './PriorStage'
import {
  conjugateModelOf,
  levelOf,
  parameterDomainOf,
  populationDomainOf,
  remainingObservations,
  trueParameter,
  type UpdateAction,
  type UpdateState,
} from './state'
import { FAMILY_NOTE, PARAMETER_SYMBOL } from './texts'

const POPULATION_HEIGHT = 140
const SAMPLE_HEIGHT = 92
const POSTERIOR_HEIGHT = 320

interface UpdatePanelProps {
  state: UpdateState
  dispatch: Dispatch<UpdateAction>
}

/** Modo actualización: una sola muestra que crece y la prior que se transforma en el posterior. */
export function UpdatePanel({ state, dispatch }: UpdatePanelProps) {
  const { ref: columnRef, width } = usePlotWidth<HTMLDivElement>()
  const populationRef = useRef<HTMLDivElement>(null)
  const sampleRef = useRef<HTMLDivElement>(null)
  const [geometry, setGeometry] = useState<SamplingGeometry | null>(null)

  const { family, population, data, display, pending, playing, speed } = state
  const def = distributions[population.family]
  const model = useMemo(() => conjugateModelOf(state), [state.family, state.hyper, state.population]) // eslint-disable-line react-hooks/exhaustive-deps
  const symbol = PARAMETER_SYMBOL[family]
  const level = levelOf(state.levelIndex)
  const truth = trueParameter(population)
  const populationDomain = useMemo(() => populationDomainOf(population), [population])
  const parameterDomain = useMemo(() => parameterDomainOf(state), [state.family, state.hyper, state.population]) // eslint-disable-line react-hooks/exhaustive-deps
  const popGeometry = useMemo(() => populationGeometry(population, populationDomain), [population, populationDomain])

  // Valores reales (fórmula, lecturas, anuncio)…
  const posterior = useMemo(() => posteriorOf(model, data), [model, data])
  const interval = useMemo(() => equalTailInterval(posterior, level.alpha), [posterior, level.alpha])
  const posteriorMean = meanOf(posterior)
  const map = modeOf(posterior)
  const mle = maximumLikelihood(family, data)

  // …y los del gráfico, que pasan suavemente de la muestra anterior a la nueva.
  const [tweenN, tweenSum] = useTweenedVector([data.n, data.sum], MORPH_MS) as [number, number]
  const shownData = useMemo(() => ({ n: tweenN, sum: tweenSum }), [tweenN, tweenSum])
  const shownPosterior = useMemo(() => posteriorOf(model, shownData), [model, shownData])
  const shownLikelihood = useMemo(() => normalizedLikelihood(model, shownData), [model, shownData])
  const shownInterval = useMemo(
    () => (display.interval ? equalTailInterval(shownPosterior, level.alpha) : null),
    [display.interval, shownPosterior, level.alpha],
  )

  useLayoutEffect(() => {
    const column = columnRef.current
    const pop = populationRef.current
    const smp = sampleRef.current
    if (!column || !pop || !smp) return
    const top = column.getBoundingClientRect().top
    const next: SamplingGeometry = {
      width,
      populationTop: pop.getBoundingClientRect().top - top,
      sampleTop: smp.getBoundingClientRect().top - top,
      populationHeight: POPULATION_HEIGHT,
      sampleHeight: SAMPLE_HEIGHT,
    }
    setGeometry((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [width, state, columnRef])

  const draw = (count: number) => {
    const size = Math.min(count, remainingObservations(state))
    if (size <= 0) return
    dispatch({ type: 'draw', values: sampleIID(population, size, browserRandom) })
    // Sin animación, la tanda se suma enseguida.
    if (prefersReducedMotion()) dispatch({ type: 'commit', id: state.nextId })
  }
  // Reproducción continua: cuando la observación anterior ya llegó, tras una pausa breve cae la siguiente.
  const drawRef = useRef(draw)
  useLayoutEffect(() => {
    drawRef.current = draw
  })
  const filled = state.observations.length
  useEffect(() => {
    if (!playing || pending) return
    const wait = (prefersReducedMotion() ? PLAY_STEP_MS : PLAY_PAUSE_MS) / speed
    const timer = window.setTimeout(() => drawRef.current(1), wait)
    return () => window.clearTimeout(timer)
  }, [playing, pending, filled, speed])

  const commit = useCallback((id: number) => dispatch({ type: 'commit', id }), [dispatch])
  const toggle = (key: DisplayToggle) => (value: boolean) => dispatch({ type: 'display', key, value })

  const detail = detailTex(model, data)
  const full = remainingObservations(state) <= 0
  const announcement =
    data.n === 0
      ? ''
      : `${dataText(family, data)}. Posterior ${distributionText(posterior)}: media ${formatNumber(posteriorMean)}; ` +
        `intervalo de credibilidad del ${formatPercent(level.level)} [${formatNumber(interval.lower)}; ${formatNumber(interval.upper)}].`

  return (
    <>
      <div className="vis-column" ref={columnRef}>
        <PriorStage family={family} hyper={state.hyper} model={model} dispatch={dispatch} />

        <section className="stage" aria-labelledby="stage-population">
          <div className="stage-head">
            <h2 id="stage-population">Población</h2>
            <span className="stage-formula">
              <TeX tex={withModel(population, (d, p) => d.texWithValues(p))} />
            </span>
            <div className="stage-controls">
              <ParameterSliders
                model={population}
                onChange={(id, value) => dispatch({ type: 'param', id, value })}
                limits={PARAMETER_LIMITS}
              />
            </div>
          </div>
          <div ref={populationRef}>
            <PopulationPlot model={population} domain={populationDomain} width={width} height={POPULATION_HEIGHT} />
          </div>
        </section>

        <section className="stage" aria-labelledby="stage-sample">
          <div className="stage-head">
            <h2 id="stage-sample">Muestra</h2>
            <span className="stage-formula">{dataText(family, data)}</span>
            <div className="stage-controls sample-actions">
              <ActionButton primary onClick={() => dispatch({ type: 'play', playing: !playing })} disabled={!playing && full}>
                {playing ? <PauseIcon /> : <PlayIcon />}
                <span>{playing ? 'Pausar' : 'Iniciar'}</span>
              </ActionButton>
              <ActionButton onClick={() => draw(1)} disabled={full || playing}>
                Una observación
              </ActionButton>
              <ActionButton onClick={() => draw(BATCH_OBSERVATIONS)} disabled={full || playing}>
                +{BATCH_OBSERVATIONS} observaciones
              </ActionButton>
              <ActionButton onClick={() => dispatch({ type: 'clear' })} disabled={data.n === 0 && !pending}>
                Nueva muestra
              </ActionButton>
              <SpeedSelector
                speeds={SPEEDS}
                speed={speed}
                onSpeed={(v) => dispatch({ type: 'speed', speed: v as Speed })}
                formatSpeed={(v) => `${formatNumber(v)}×`}
              />
            </div>
          </div>
          <div ref={sampleRef}>
            <SamplePlot
              domain={populationDomain}
              observations={state.observations}
              discrete={def.measure === 'pmf'}
              width={width}
              height={SAMPLE_HEIGHT}
              title="Muestra"
              emptyMessage={pending ? undefined : 'Agregá observaciones para actualizar la prior'}
            />
          </div>
          {full && <p className="plot-caption">Se alcanzó el máximo de {formatNumber(MAX_OBSERVATIONS)} observaciones.</p>}
        </section>

        <section className="stage stage-posterior" aria-labelledby="stage-posterior">
          <div className="stage-head">
            <h2 id="stage-posterior">Posterior</h2>
            <span className="stage-formula posterior-formula">
              <TeX tex={updateTex(model, data)} />
            </span>
            <div className="stage-controls">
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
          </div>
          {detail && (
            <p className="posterior-detail">
              <TeX tex={detail} />
            </p>
          )}
          <fieldset className="posterior-toggles">
            <legend className="visually-hidden">Qué mostrar en el gráfico</legend>
            <Checkbox id="show-mean" checked={display.mean} onChange={toggle('mean')}>
              Media a posteriori <Value show={display.mean}>{formatNumber(posteriorMean)}</Value>
            </Checkbox>
            <Checkbox id="show-interval" checked={display.interval} onChange={toggle('interval')}>
              Intervalo de credibilidad {formatPercent(level.level)}{' '}
              <Value show={display.interval}>{`[${formatNumber(interval.lower)}; ${formatNumber(interval.upper)}]`}</Value>
            </Checkbox>
            <Checkbox id="show-map" checked={display.map} onChange={toggle('map')}>
              MAP <Value show={display.map}>{map === null ? 'no es único' : formatNumber(map)}</Value>
            </Checkbox>
            <Checkbox id="show-mle" checked={display.mle} onChange={toggle('mle')}>
              MLE <Value show={display.mle}>{mle === null ? '—' : `${symbol.hatText} = ${formatNumber(mle)}`}</Value>
            </Checkbox>
            <Checkbox id="show-prior" checked={display.prior} onChange={toggle('prior')}>
              Prior
            </Checkbox>
            <Checkbox id="show-likelihood" checked={display.likelihood} onChange={toggle('likelihood')}>
              Verosimilitud
            </Checkbox>
            <Checkbox id="show-truth" checked={display.truth} onChange={toggle('truth')}>
              Valor verdadero <Value show={display.truth}>{`${symbol.text} = ${formatNumber(truth)}`}</Value>
            </Checkbox>
          </fieldset>
          <PosteriorPlot
            domain={parameterDomain}
            posterior={shownPosterior}
            prior={display.prior ? model.prior : null}
            likelihood={display.likelihood ? shownLikelihood : null}
            marks={{
              mean: display.mean ? meanOf(shownPosterior) : null,
              map: display.map ? modeOf(shownPosterior) : null,
              mle: display.mle ? maximumLikelihood(family, shownData) : null,
              interval: shownInterval,
              level: level.level,
            }}
            truth={display.truth ? truth : null}
            symbol={symbol.text}
            width={width}
            height={POSTERIOR_HEIGHT}
          />
        </section>

        {pending && geometry && (
          <FallingObservations
            key={pending.id}
            pending={pending}
            observations={state.observations}
            geometry={geometry}
            domain={populationDomain}
            population={popGeometry}
            discrete={def.measure === 'pmf'}
            speed={speed}
            onDone={commit}
          />
        )}
      </div>

      <p className="visually-hidden" aria-live="polite">
        {/* Durante la reproducción no se anuncia cada observación: se anuncia al pausar. */}
        {pending || playing ? '' : announcement}
      </p>

      <details className="explanation">
        <summary>¿Qué estoy observando?</summary>
        <div className="explanation-body">
          <p>
            La prior resume lo que se cree sobre {symbol.text} antes de ver datos. Cada observación aporta su
            verosimilitud, y el posterior es proporcional al producto de las dos: es la nueva creencia sobre{' '}
            {symbol.text}, que sirve de prior para la observación siguiente.
          </p>
          <p>
            La verosimilitud se dibuja normalizada (con área 1) para poder compararla con la prior y el posterior. Su
            máximo es el MLE. Con pocas observaciones el posterior queda entre la prior y la verosimilitud; a medida que
            llegan datos se parece cada vez más a la verosimilitud y se angosta alrededor del valor verdadero.
          </p>
          <p>
            El intervalo de credibilidad deja la misma probabilidad a posteriori a cada lado. Se interpreta como una
            probabilidad sobre {symbol.text} dados los datos observados: con un 95 %, {symbol.text} está en el
            intervalo con probabilidad 0,95 según el posterior.
          </p>
          <p>
            «Iniciar» agrega observaciones de a una, sin parar, hasta que pauses o se llene la muestra: es como
            apretar «Una observación» muchas veces seguidas. El posterior de cada paso es la prior del siguiente.
          </p>
          <p>
            Cambiar la prior no cambia la muestra: el posterior se recalcula con los mismos datos. Así se ve cuánto pesa
            la prior, que vale como una cantidad de observaciones previas. Se puede mover también durante la
            reproducción.
          </p>
          {FAMILY_NOTE[family] && <p>{FAMILY_NOTE[family]}</p>}
        </div>
      </details>
    </>
  )
}

/** Valor junto a un toggle: sólo se muestra si el toggle está encendido. */
function Value({ show, children }: { show: boolean; children: string }) {
  return show ? <span className="toggle-value tabular">{children}</span> : null
}
