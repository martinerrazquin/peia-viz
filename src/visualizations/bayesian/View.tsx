import { type KeyboardEvent, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import { prefersReducedMotion } from '../../components/animation/useTweened'
import { Select, type SelectOption } from '../../components/controls/Select'
import '../../components/controls/controls.css'
import '../../components/experiment/experiment.css'
import { distributions } from '../../core/distributions/registry'
import { OFFERED_FAMILIES } from './config'
import { RepetitionController } from './repetition'
import { RepetitionPanel } from './RepetitionPanel'
import { conjugateModelOf, initialUpdateState, updateReducer } from './state'
import { UpdatePanel } from './UpdatePanel'
import './bayesian.css'

const familyOptions: SelectOption[] = OFFERED_FAMILIES.map((f) => ({ value: f, label: distributions[f].name }))

type Tab = 'update' | 'repetition'
const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'update', label: 'Actualización' },
  { id: 'repetition', label: 'Repetición' },
]

/**
 * VIS-06 · Estadística bayesiana. Dos pestañas sobre la misma población, la
 * misma prior y el mismo nivel: actualización (una muestra que crece) y
 * repetición (muchas muestras, cada una con su intervalo de credibilidad).
 */
export function BayesianView() {
  const [shared, dispatch] = useReducer(updateReducer, undefined, () => initialUpdateState())
  const [tab, setTab] = useState<Tab>('update')
  const model = useMemo(() => conjugateModelOf(shared), [shared.family, shared.hyper, shared.population]) // eslint-disable-line react-hooks/exhaustive-deps

  // El controlador de la repetición vive mientras la vista está abierta: sus resultados se conservan al cambiar de pestaña.
  const [controller] = useState(() => new RepetitionController(model, shared.population, shared.levelIndex, { reducedMotion: prefersReducedMotion() }))
  const repetition = useSyncExternalStore(controller.subscribe, controller.getState)
  useEffect(() => controller.setModel(model, shared.population), [controller, model, shared.population])
  useEffect(() => controller.setLevel(shared.levelIndex), [controller, shared.levelIndex])
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => controller.setReducedMotion(media.matches)
    media.addEventListener('change', onChange)
    return () => {
      media.removeEventListener('change', onChange)
      controller.dispose()
    }
  }, [controller])

  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ update: null, repetition: null })
  const select = (next: Tab) => {
    // Al cambiar de pestaña, la ejecución de la que se deja queda en pausa.
    if (next !== 'repetition') controller.pause()
    else dispatch({ type: 'play', playing: false })
    setTab(next)
  }
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const index = TABS.findIndex((t) => t.id === tab)
    const nextIndex =
      e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (index + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length
    const next = (TABS[nextIndex] as (typeof TABS)[number]).id
    select(next)
    tabRefs.current[next]?.focus()
  }

  return (
    <article className="vis vis-bayes" aria-labelledby="vis06-title">
      <header className="vis-header">
        <h1 id="vis06-title" tabIndex={-1}>
          Estadística bayesiana
        </h1>
        <p className="vis-subtitle">
          Combiná lo que creés antes de ver datos (la prior) con lo que dicen las observaciones (la verosimilitud) y
          mirá cómo se forma la distribución a posteriori.
        </p>
      </header>

      <div className="vis-setup bayes-setup">
        <Select
          id="family"
          label="Población"
          value={shared.family}
          options={familyOptions}
          onChange={(f) => dispatch({ type: 'family', family: f as typeof shared.family })}
        />
        <div className="bayes-tabs" role="tablist" aria-label="Modo">
          {TABS.map((t) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              className="bayes-tab"
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => select(t.id)}
              onKeyDown={onTabKey}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'update' ? (
          <UpdatePanel state={shared} dispatch={dispatch} />
        ) : (
          <RepetitionPanel shared={shared} dispatch={dispatch} model={model} controller={controller} state={repetition} />
        )}
      </div>
    </article>
  )
}
