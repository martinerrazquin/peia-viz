/**
 * Bins estables para acumular estimaciones continuas. Un mismo conjunto de
 * bins (origen y ancho registrados) sirve para la pila de puntos (B < 100) y
 * para el histograma de densidad (B ≥ 100): al pasar de una representación a
 * la otra cada columna se convierte en su barra.
 *
 * El ancho es un parámetro de presentación: se elige a partir de la escala
 * típica del estimador, con un mínimo en píxeles para que barras y puntos
 * sigan siendo legibles y un máximo de ~30 bins en el dominio visible.
 */
import type { Domain } from './domains'

export interface BinSpec {
  /** Borde izquierdo del bin 0. Los índices pueden ser negativos. */
  origin: number
  width: number
}

export interface BinSpecInput {
  domain: Domain
  /** Escala típica (desvío o equivalente robusto) del estimador; ≤ 0 o no finita si no se conoce. */
  spread: number
  /** Ancho mínimo en unidades de datos (equivalente a unos píxeles). */
  minWidth: number
  /** Cantidad mínima de bins en el dominio (el ancho no supera dominio/maxAcross). */
  binsAcross?: number
  /** Fracción del desvío por bin. */
  spreadFraction?: number
}

export function makeBinSpec({
  domain,
  spread,
  minWidth,
  binsAcross = 30,
  spreadFraction = 0.25,
}: BinSpecInput): BinSpec {
  const maxWidth = (domain[1] - domain[0]) / binsAcross
  let width = spread > 0 && Number.isFinite(spread) ? spread * spreadFraction : maxWidth
  width = Math.min(maxWidth, Math.max(width, minWidth))
  return { origin: domain[0], width }
}

export function binIndex(spec: BinSpec, x: number): number {
  return Math.floor((x - spec.origin) / spec.width)
}

export function binLeft(spec: BinSpec, j: number): number {
  return spec.origin + j * spec.width
}

export function binCenter(spec: BinSpec, j: number): number {
  return spec.origin + (j + 0.5) * spec.width
}

/** Conteo por bin (sólo bins no vacíos). Usa el valor exacto de cada estimación. */
export function countByBin(values: Iterable<number>, spec: BinSpec): Map<number, number> {
  const counts = new Map<number, number>()
  for (const v of values) {
    const j = binIndex(spec, v)
    counts.set(j, (counts.get(j) ?? 0) + 1)
  }
  return counts
}

/** Conteo por clave entera (estimadores en retícula, p. ej. k de p̂ = k/n). */
export function countByKey(keys: Iterable<number>): Map<number, number> {
  const counts = new Map<number, number>()
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
  return counts
}

/** Altura de densidad de un bin: c_j / (B·Δ). */
export function densityHeight(count: number, total: number, width: number): number {
  return total > 0 ? count / (total * width) : 0
}
