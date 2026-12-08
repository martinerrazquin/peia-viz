import { Math } from '../../components/math/Math'
import './sampling-distributions.css'

/**
 * VIS-01 · Distribuciones muestrales.
 * Etapa 0: sólo encabezado. Los gráficos y controles llegan en etapas posteriores.
 */
export function SamplingDistributionsView() {
  return (
    <article className="vis" aria-labelledby="vis01-title">
      <header className="vis-header">
        <h1 id="vis01-title">Distribuciones muestrales</h1>
        <p className="vis-subtitle">Observá cómo distintas muestras producen distintas estimaciones.</p>
      </header>
      <p className="vis-placeholder">
        En construcción. Población de ejemplo: <Math tex="X \sim \mathcal{N}(\mu, \sigma^2)" />
      </p>
    </article>
  )
}
