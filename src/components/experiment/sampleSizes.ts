/**
 * Tamaños muestrales ofrecidos en las visualizaciones de muestreo repetido
 * (favorecen valores pequeños; límites 1–500).
 */
export const SAMPLE_SIZES: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 500,
]

/** Tamaños válidos para un procedimiento o estimador con n mínimo `minN`. */
export function sampleSizesFor(minN: number): number[] {
  return SAMPLE_SIZES.filter((n) => n >= minN)
}

/** n válido más cercano por arriba (o el mayor disponible). */
export function adjustSampleSize(n: number, minN: number): number {
  const sizes = sampleSizesFor(minN)
  return sizes.find((s) => s >= n) ?? (sizes.at(-1) as number)
}
