/**
 * Política de dominios horizontales (lineamientos §5.3, VIS-01 §7.3 con las
 * decisiones acordadas):
 *
 * - Población y muestra comparten eje. Los estimadores con las mismas
 *   unidades que X (μ, p, θ) usan ese MISMO eje, para comparar a simple vista
 *   la dispersión de X y la del estimador. σ² y λ usan un eje propio desde 0.
 * - Dentro de una misma familia y objetivo el dominio sólo se expande (nunca
 *   se recentra ni se contrae al mover parámetros o n). Cambiar de familia o
 *   de objetivo, o «Reiniciar», recompone el dominio.
 * - Los valores que caen fuera del dominio no se descartan: se señalan con
 *   una marca de desborde (ver `overflow.ts`).
 */
import { distributions, type PopulationModel, withModel } from '../distributions/registry'
import { type EstimatorDefinition, targets, trueValue } from '../estimators/catalog'

export type Domain = readonly [number, number]

export function unionDomain(a: Domain, b: Domain): Domain {
  return [Math.min(a[0], b[0]), Math.max(a[1], b[1])]
}

export function padDomain(d: Domain, left: number, right = left): Domain {
  const w = d[1] - d[0] || Math.abs(d[0]) || 1
  return [d[0] - left * w, d[1] + right * w]
}

export function containsDomain(outer: Domain, inner: Domain): boolean {
  return outer[0] <= inner[0] && outer[1] >= inner[1]
}

/** Margen visual del eje poblacional (fracción del ancho). */
const POPULATION_PAD = 0.04
/** Bernoulli: margen amplio para que las masas en 0 y 1 no queden en el borde. */
const DISCRETE_PAD = 0.12
/** Margen derecho de los ejes propios (σ², λ). */
const OWN_AXIS_PAD = 0.04

/** Intervalo que la población necesita mostrar (sin margen). */
export function populationSpan(model: PopulationModel): Domain {
  return withModel(model, (def, params) => def.suggestedRange(params))
}

/**
 * Intervalo adicional que requieren los estimadores del objetivo en el eje
 * compartido. Uniforme: [0, 2θ] cubre máximo, máximo corregido y 2x̄.
 */
export function sharedEstimatorSpan(model: PopulationModel, estimator: EstimatorDefinition): Domain | null {
  if (estimator.target === 'theta' && model.family === 'uniform') return [0, 2 * model.params.theta]
  return null
}

/** Intervalo necesario en un eje propio (σ², λ): desde 0 hasta el rango relevante y el valor verdadero. */
export function ownEstimatorSpan(
  model: PopulationModel,
  estimator: EstimatorDefinition,
  relevantUpper: number | null,
): Domain {
  const truth = trueValue(model, estimator.target)
  const upper = Math.max(relevantUpper ?? 3 * truth, 1.5 * truth)
  return [0, upper]
}

function paddedPopulation(model: PopulationModel, estimator: EstimatorDefinition): Domain {
  let span = populationSpan(model)
  const extra = sharedEstimatorSpan(model, estimator)
  if (extra) span = unionDomain(span, extra)
  const pad = distributions[model.family].measure === 'pmf' ? DISCRETE_PAD : POPULATION_PAD
  return padDomain(span, pad)
}

function paddedOwn(span: Domain): Domain {
  return [span[0], span[1] + OWN_AXIS_PAD * (span[1] - span[0])]
}

export interface AxesState {
  family: PopulationModel['family']
  target: EstimatorDefinition['target']
  /** Eje compartido por población y muestra (y estimador, si tiene las mismas unidades). */
  population: Domain
  /** Eje propio del estimador, o null si comparte el de la población. */
  estimatorOwn: Domain | null
}

export interface AxesInput {
  model: PopulationModel
  estimator: EstimatorDefinition
  /** Extremo superior del rango relevante de la referencia teórica (si existe). */
  relevantUpper: number | null
}

/**
 * Calcula los ejes para la configuración actual. Si `previous` corresponde a
 * la misma familia y objetivo, sólo expande; si no (o si `recompose`), parte
 * de cero.
 */
export function computeAxes(previous: AxesState | null, input: AxesInput, recompose = false): AxesState {
  const { model, estimator, relevantUpper } = input
  const target = targets[estimator.target]
  const population = paddedPopulation(model, estimator)
  const own = target.sameUnitsAsX ? null : paddedOwn(ownEstimatorSpan(model, estimator, relevantUpper))

  const sameContext =
    previous !== null && !recompose && previous.family === model.family && previous.target === estimator.target
  if (!sameContext) {
    return { family: model.family, target: estimator.target, population, estimatorOwn: own }
  }
  return {
    family: model.family,
    target: estimator.target,
    population: containsDomain(previous.population, population)
      ? previous.population
      : unionDomain(previous.population, population),
    estimatorOwn:
      own === null
        ? null
        : previous.estimatorOwn && containsDomain(previous.estimatorOwn, own)
          ? previous.estimatorOwn
          : unionDomain(previous.estimatorOwn ?? own, own),
  }
}

/** Dominio del gráfico de la distribución muestral. */
export function estimatorDomain(axes: AxesState): Domain {
  return axes.estimatorOwn ?? axes.population
}
