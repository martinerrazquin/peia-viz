/**
 * Galería de revisión visual (SÓLO desarrollo; no se incluye en el build de
 * producción). Casos estáticos generados con una fuente determinista.
 * Abrir con `npm run dev` en /peia-viz/#galeria.
 */
import { usePlotWidth } from '../components/plots/usePlotWidth'
import { Math as TeX } from '../components/math/Math'
import type { PopulationModel } from '../core/distributions/registry'
import { findEstimator, targets, trueValue } from '../core/estimators/catalog'
import { spreadHint } from '../core/estimators/spread'
import { computeAxes, estimatorDomain } from '../core/plotting/domains'
import { createSeededRandom } from '../core/random/seeded'
import { sampleIID } from '../core/sampling/sample'
import { PopulationPlot } from '../components/experiment/PopulationPlot'
import { SamplePlot } from '../components/experiment/SamplePlot'
import { SamplingDistributionPlot } from '../visualizations/sampling-distributions/plots/SamplingDistributionPlot'
import { approximateReference, exactReference } from '../visualizations/sampling-distributions/theory/references'
import { BayesGallery } from './BayesGallery'
import { HypothesisGallery } from './HypothesisGallery'
import { IntervalGallery } from './IntervalGallery'
import './gallery.css'

interface Case {
  title: string
  model: PopulationModel
  estimatorId: string
  n: number
  B: number
  theory: boolean
  tcl?: boolean
}

const cases: Case[] = [
  { title: 'Normal / media, n = 5, B = 20, sin teoría (pilas de conteo)', model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'mean', n: 5, B: 20, theory: false },
  { title: 'Normal / media, n = 5, B = 20, con teoría (puntos en escala de densidad)', model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'mean', n: 5, B: 20, theory: true },
  { title: 'Normal / media, n = 10, B = 1000, con teoría', model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'mean', n: 10, B: 1000, theory: true },
  { title: 'Normal / media, n = 100, B = 1000, con teoría (eje compartido: contracción)', model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'mean', n: 100, B: 1000, theory: true },
  { title: 'Normal / mediana, n = 10, B = 1000 (sin referencia en V1)', model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'median', n: 10, B: 1000, theory: false },
  { title: 'Normal / varianza corregida, n = 2, B = 1000, con teoría (χ²₁)', model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'variance-corrected', n: 2, B: 1000, theory: true },
  { title: 'Normal / varianza MV, n = 10, B = 1000, con teoría', model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'variance-mle', n: 10, B: 1000, theory: true },
  { title: 'Normal n = 500: muestra con apilamiento por colisión; B = 0 con teoría', model: { family: 'normal', params: { mu: 0, sigma: 2 } }, estimatorId: 'mean', n: 500, B: 0, theory: true },
  { title: 'Bernoulli p = 0,3, n = 10, B = 50, exacta + TCL', model: { family: 'bernoulli', params: { p: 0.3 } }, estimatorId: 'mean', n: 10, B: 50, theory: true, tcl: true },
  { title: 'Bernoulli p = 0,3, n = 10, B = 1000, exacta + TCL', model: { family: 'bernoulli', params: { p: 0.3 } }, estimatorId: 'mean', n: 10, B: 1000, theory: true, tcl: true },
  { title: 'Bernoulli p = 0,3, n = 500, B = 1000, exacta (muestra como conteos)', model: { family: 'bernoulli', params: { p: 0.3 } }, estimatorId: 'mean', n: 500, B: 1000, theory: true },
  { title: 'Bernoulli p = 0, n = 20, B = 200, exacta (masa puntual)', model: { family: 'bernoulli', params: { p: 0 } }, estimatorId: 'mean', n: 20, B: 200, theory: true },
  { title: 'Uniforme θ = 5 / máximo corregido, n = 5, B = 1000, con teoría', model: { family: 'uniform', params: { theta: 5 } }, estimatorId: 'max-corrected', n: 5, B: 1000, theory: true },
  { title: 'Uniforme θ = 5 / dos veces la media, n = 5, B = 60 (sin referencia)', model: { family: 'uniform', params: { theta: 5 } }, estimatorId: 'twice-mean', n: 5, B: 60, theory: false },
  { title: 'Exponencial λ = 1 / inversa de la media, n = 1, B = 1000, con teoría (desborde)', model: { family: 'exponential', params: { lambda: 1 } }, estimatorId: 'reciprocal-mean', n: 1, B: 1000, theory: true },
  { title: 'Exponencial λ = 1 / inversa corregida, n = 10, B = 1000, con teoría', model: { family: 'exponential', params: { lambda: 1 } }, estimatorId: 'reciprocal-mean-corrected', n: 10, B: 1000, theory: true },
]

function GalleryCase({ c, width, seed }: { c: Case; width: number; seed: number }) {
  const estimator = findEstimator(c.model.family, c.estimatorId)
  const rng = createSeededRandom(seed)
  const estimates: number[] = []
  const keys: number[] = []
  let sample: number[] = []
  for (let b = 0; b < c.B; b++) {
    sample = sampleIID(c.model, c.n, rng)
    estimates.push(estimator.estimate(sample))
    if (estimator.lattice) keys.push(estimator.lattice.key(sample))
  }
  if (c.B === 0) sample = sampleIID(c.model, c.n, rng)
  const exact = exactReference(c.model, estimator, c.n)
  const approx = c.tcl ? approximateReference(c.model, estimator, c.n) : null
  const axes = computeAxes(null, { model: c.model, estimator, relevantUpper: exact?.relevantRange[1] ?? null })
  const target = targets[estimator.target]
  return (
    <section className="gallery-case">
      <h2>{c.title}</h2>
      <p className="gallery-formula">
        <TeX tex={`${estimator.formulaTex}${c.B > 0 ? ` = ${estimates.at(-1)?.toFixed(3)}` : ''}`} />
        {exact && c.theory && (
          <>
            {'  ·  '}
            <TeX tex={exact.tex} />
          </>
        )}
      </p>
      <PopulationPlot model={c.model} domain={axes.population} width={width} height={170} />
      <SamplePlot domain={axes.population} observations={sample} discrete={c.model.family === 'bernoulli'} width={width} height={96} />
      <SamplingDistributionPlot
        domain={estimatorDomain(axes)}
        estimates={estimates}
        lattice={estimator.lattice ? { keys, n: c.n } : null}
        spread={spreadHint(c.model, estimator, c.n)}
        reference={c.theory ? exact : null}
        approximation={approx}
        trueValue={trueValue(c.model, estimator.target)}
        targetSymbol={target.symbolText}
        width={width}
        height={210}
      />
    </section>
  )
}

export default function Gallery() {
  const { ref, width } = usePlotWidth<HTMLDivElement>()
  return (
    <div ref={ref} className="gallery">
      <h1>Galería de revisión (sólo desarrollo)</h1>
      <BayesGallery />
      <HypothesisGallery />
      <IntervalGallery />
      <h2 className="gallery-section">Distribuciones muestrales (VIS-01)</h2>
      {cases.map((c, i) => (
        <GalleryCase key={c.title} c={c} width={width} seed={1000 + i} />
      ))}
    </div>
  )
}
