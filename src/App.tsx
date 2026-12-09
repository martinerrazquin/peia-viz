import { lazy, Suspense, useEffect, useState } from 'react'
import { SiteShell } from './components/layout/SiteShell'
import './components/plots/plots.css'
import { SamplingDistributionsView } from './visualizations/sampling-distributions/View'

// Galería de revisión visual: sólo en desarrollo (se elimina del build de producción).
const Gallery = import.meta.env.DEV ? lazy(() => import('./dev/Gallery')) : null

function useHash(): string {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

export function App() {
  const hash = useHash()
  return (
    <SiteShell>
      {Gallery && hash === '#galeria' ? (
        <Suspense fallback={<p>Cargando galería…</p>}>
          <Gallery />
        </Suspense>
      ) : (
        <SamplingDistributionsView />
      )}
    </SiteShell>
  )
}
