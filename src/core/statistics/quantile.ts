/**
 * Cuantil numérico a partir de una densidad, para SUGERENCIAS DE ESCALA
 * (rangos de ejes). No se usa para ningún valor estadístico mostrado.
 *
 * Integra con la regla del punto medio sobre la malla x = a + (b − a)·t²,
 * que concentra puntos junto al extremo inferior y tolera singularidades
 * integrables allí (p. ej. χ²₁ en 0).
 */
export function numericQuantile(
  density: (x: number) => number,
  lower: number,
  initialUpper: number,
  prob: number,
  steps = 4000,
): number {
  if (!(prob > 0 && prob < 1)) throw new RangeError(`requiere 0 < prob < 1: ${prob}`)
  let upper = initialUpper
  for (let attempt = 0; attempt < 40; attempt++) {
    const span = upper - lower
    const dt = 1 / steps
    let cumulative = 0
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) * dt
      const x = lower + span * t * t
      cumulative += density(x) * 2 * t * span * dt
      if (cumulative >= prob) {
        const tEnd = (i + 1) * dt
        return lower + span * tEnd * tEnd
      }
    }
    upper = lower + span * 2
  }
  return upper
}
