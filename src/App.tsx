import { SiteShell } from './components/layout/SiteShell'
import { SamplingDistributionsView } from './visualizations/sampling-distributions/View'

export function App() {
  return (
    <SiteShell>
      <SamplingDistributionsView />
    </SiteShell>
  )
}
