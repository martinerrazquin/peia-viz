import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { SiteShell } from './components/layout/SiteShell'
import './components/plots/plots.css'
import { Home } from './pages/Home'
import { type Route, routeFor, routeTitle } from './routes'
import { ConfidenceIntervalsView } from './visualizations/confidence-intervals/View'
import { TwoSampleIntervalsView } from './visualizations/two-sample-intervals/View'
import { HypothesisTestsView } from './visualizations/hypothesis-tests/View'
import { TwoSampleTestsView } from './visualizations/two-sample-tests/View'
import { SamplingDistributionsView } from './visualizations/sampling-distributions/View'
import { BayesianView } from './visualizations/bayesian/View'

// Galería de revisión visual: sólo en desarrollo (se elimina del build de producción).
const Gallery = import.meta.env.DEV ? lazy(() => import('./dev/Gallery')) : null

function useRoute(): Route {
  const [route, setRoute] = useState(() => routeFor(window.location.hash))
  useEffect(() => {
    const onChange = () => setRoute(routeFor(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export function App() {
  const route = useRoute()
  const firstRender = useRef(true)

  // Al cambiar de página: título, arriba de todo y foco en el encabezado (lectores de pantalla y teclado).
  useEffect(() => {
    document.title = routeTitle[route]
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    window.scrollTo(0, 0)
    document.querySelector<HTMLElement>('main h1')?.focus()
  }, [route])

  return (
    <SiteShell>
      {route === 'gallery' && Gallery ? (
        <Suspense fallback={<p>Cargando galería…</p>}>
          <Gallery />
        </Suspense>
      ) : route === 'sampling-distributions' ? (
        <SamplingDistributionsView />
      ) : route === 'confidence-intervals' ? (
        <ConfidenceIntervalsView />
      ) : route === 'two-sample-intervals' ? (
        <TwoSampleIntervalsView />
      ) : route === 'hypothesis-tests' ? (
        <HypothesisTestsView />
      ) : route === 'two-sample-tests' ? (
        <TwoSampleTestsView />
      ) : route === 'bayesian' ? (
        <BayesianView />
      ) : (
        <Home />
      )}
    </SiteShell>
  )
}
