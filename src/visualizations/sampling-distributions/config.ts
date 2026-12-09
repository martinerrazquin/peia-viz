/**
 * Valores iniciales de VIS-01 (ajustables tras revisión visual, sin cambiar
 * su significado estadístico). Fases, velocidades, lotes y límite de B son
 * comunes a las visualizaciones de muestreo repetido (ver
 * components/experiment/runner.ts).
 */
import { MAX_RESULTS } from '../../components/experiment/runner'

/** Tamaños muestrales del slider (favorecen valores pequeños; límites 1–500). */
export const SAMPLE_SIZES: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 500,
]

export const DEFAULT_N = 10

/** Límite técnico de estimaciones por configuración. */
export const MAX_ESTIMATES = MAX_RESULTS

/** A partir de este B las estimaciones se muestran agregadas (histograma/barras). */
export const AGGREGATE_THRESHOLD = 100

/** Tamaños válidos para un estimador con n mínimo `minN`. */
export function sampleSizesFor(minN: number): number[] {
  return SAMPLE_SIZES.filter((n) => n >= minN)
}

/** n válido más cercano por arriba (o el mayor disponible). */
export function adjustSampleSize(n: number, minN: number): number {
  const sizes = sampleSizesFor(minN)
  return sizes.find((s) => s >= n) ?? (sizes.at(-1) as number)
}
