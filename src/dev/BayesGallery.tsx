/**
 * Casos de revisión del gráfico del posterior (SÓLO desarrollo): datos fijos
 * y los modelos conjugados reales.
 */
import { PosteriorPlot } from '../components/bayes/PosteriorPlot'
import { usePlotWidth } from '../components/plots/usePlotWidth'
import { Math as TeX } from '../components/math/Math'
import {
  type ConjugateModel,
  maximumLikelihood,
  normalizedLikelihood,
  posteriorOf,
  type SampleSummary,
} from '../core/bayes/conjugate'
import { distributionTex } from '../core/bayes/describe'
import {
  betaDistribution,
  equalTailInterval,
  gammaDistribution,
  meanOf,
  modeOf,
  normalDistribution,
} from '../core/bayes/distribution'
import type { Domain } from '../core/plotting/domains'

interface BayesCase {
  title: string
  model: ConjugateModel
  data: SampleSummary
  truth: number
  domain: Domain
  symbol: string
  showMap?: boolean
}

const beta22: ConjugateModel = { family: 'bernoulli', prior: betaDistribution(2, 2) }
const jeffreys: ConjugateModel = { family: 'bernoulli', prior: betaDistribution(0.5, 0.5) }

const cases: BayesCase[] = [
  { title: 'Beta(2, 2) sin observaciones: el posterior es la prior', model: beta22, data: { n: 0, sum: 0 }, truth: 0.3, domain: [0, 1], symbol: 'p' },
  { title: 'Beta(2, 2), 7 éxitos en 10 → Beta(9, 5), con MAP', model: beta22, data: { n: 10, sum: 7 }, truth: 0.3, domain: [0, 1], symbol: 'p', showMap: true },
  { title: 'Beta(2, 2), 31 éxitos en 100: la prior queda chata', model: beta22, data: { n: 100, sum: 31 }, truth: 0.3, domain: [0, 1], symbol: 'p' },
  { title: 'Beta(2, 2), 152 éxitos en 500: posterior muy angosto', model: beta22, data: { n: 500, sum: 152 }, truth: 0.3, domain: [0, 1], symbol: 'p', showMap: true },
  { title: 'Jeffreys Beta(0,5; 0,5) sin observaciones (no acotada en 0 y en 1)', model: jeffreys, data: { n: 0, sum: 0 }, truth: 0.3, domain: [0, 1], symbol: 'p' },
  { title: 'Jeffreys, 0 éxitos en 5 → Beta(0,5; 5,5): MAP en 0', model: jeffreys, data: { n: 5, sum: 0 }, truth: 0.3, domain: [0, 1], symbol: 'p', showMap: true },
  { title: 'Prior informativa equivocada Beta(20, 5), 3 éxitos en 10: el tirón de la prior', model: { family: 'bernoulli', prior: betaDistribution(20, 5) }, data: { n: 10, sum: 3 }, truth: 0.3, domain: [0, 1], symbol: 'p' },
  { title: 'Normal: prior N(0, 1²), σ = 2, n = 10, x̄ = 1,2 → N(0,857; 0,535²)', model: { family: 'normal', prior: normalDistribution(0, 1), sigma: 2 }, data: { n: 10, sum: 12 }, truth: 1, domain: [-5, 7], symbol: 'μ' },
  { title: 'Exponencial: prior Gamma(2, 2), 5 observaciones que suman 4 → Gamma(7, 6)', model: { family: 'exponential', prior: gammaDistribution(2, 2) }, data: { n: 5, sum: 4 }, truth: 1, domain: [0, 4], symbol: 'λ', showMap: true },
]

function GalleryCase({ c, width }: { c: BayesCase; width: number }) {
  const posterior = posteriorOf(c.model, c.data)
  return (
    <section className="gallery-case">
      <h3>{c.title}</h3>
      <p className="gallery-formula">
        <TeX tex={`${distributionTex(c.model.prior)} \\;\\to\\; ${distributionTex(posterior)}`} />
      </p>
      <PosteriorPlot
        domain={c.domain}
        posterior={posterior}
        prior={c.model.prior}
        likelihood={normalizedLikelihood(c.model, c.data)}
        marks={{
          mean: meanOf(posterior),
          map: c.showMap ? modeOf(posterior) : null,
          mle: maximumLikelihood(c.model.family, c.data),
          interval: equalTailInterval(posterior, 0.05),
          level: 0.95,
        }}
        truth={c.truth}
        symbol={c.symbol}
        width={width}
        height={300}
      />
    </section>
  )
}

export function BayesGallery() {
  const { ref, width } = usePlotWidth<HTMLDivElement>()
  return (
    <div ref={ref}>
      <h2>Estadística bayesiana: gráfico del posterior</h2>
      {cases.map((c) => (
        <GalleryCase key={c.title} c={c} width={width} />
      ))}
    </div>
  )
}
