/**
 * Valores iniciales de VIS-01 (ajustables tras revisión visual, sin cambiar
 * su significado estadístico).
 */

/** Tamaños muestrales del slider (favorecen valores pequeños; límites 1–500). */
export const SAMPLE_SIZES: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 500,
]

export const DEFAULT_N = 10

/** Límite técnico de estimaciones por configuración. */
export const MAX_ESTIMATES = 20_000

/** A partir de este B las estimaciones se muestran agregadas (histograma/barras). */
export const AGGREGATE_THRESHOLD = 100

/** Máximo de observaciones reales animadas por réplica. */
export const MAX_ANIMATED_OBSERVATIONS = 40

export type Phase = 'sampling' | 'settling' | 'computing' | 'accumulating'
export const PHASES: readonly Phase[] = ['sampling', 'settling', 'computing', 'accumulating']

/** Duración de cada fase a velocidad 1× (≈ 1,3 s por réplica). */
export const PHASE_MS: Record<Phase, number> = {
  sampling: 500,
  settling: 200,
  computing: 250,
  accumulating: 350,
}

/** Movimiento reducido: mismas etapas y orden, sin desplazamientos largos. */
export const REDUCED_MOTION_PHASE_MS: Record<Phase, number> = {
  sampling: 120,
  settling: 120,
  computing: 300,
  accumulating: 120,
}

/** Lotes disponibles (réplicas sin animación individual). */
export const BATCH_SIZES = [100, 1000] as const

/** Presupuesto de cómputo por bloque de un lote antes de ceder el control al navegador. */
export const BATCH_BLOCK_BUDGET_MS = 12

export const SPEEDS = [0.5, 1, 2] as const
export type Speed = (typeof SPEEDS)[number]

/** Tamaños válidos para un estimador con n mínimo `minN`. */
export function sampleSizesFor(minN: number): number[] {
  return SAMPLE_SIZES.filter((n) => n >= minN)
}

/** n válido más cercano por arriba (o el mayor disponible). */
export function adjustSampleSize(n: number, minN: number): number {
  const sizes = sampleSizesFor(minN)
  return sizes.find((s) => s >= n) ?? (sizes.at(-1) as number)
}
