/**
 * Valores iniciales de VIS-01 (ajustables tras revisión visual, sin cambiar
 * su significado estadístico). Fases, velocidades, lotes y límite de B son
 * comunes a las visualizaciones de muestreo repetido (ver
 * components/experiment/runner.ts).
 */
import { MAX_RESULTS } from '../../components/experiment/runner'

export { adjustSampleSize, SAMPLE_SIZES, sampleSizesFor } from '../../components/experiment/sampleSizes'

export const DEFAULT_N = 10

/** Límite técnico de estimaciones por configuración. */
export const MAX_ESTIMATES = MAX_RESULTS

/** A partir de este B las estimaciones se muestran agregadas (histograma/barras). */
export const AGGREGATE_THRESHOLD = 100
