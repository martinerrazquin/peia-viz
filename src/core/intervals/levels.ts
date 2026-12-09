/**
 * Niveles de confianza ofrecidos (pasos fijos, pedido del docente). α se guarda
 * tal cual en lugar de calcular 1 − nivel, para que α/2 no arrastre redondeo.
 */
export interface ConfidenceLevel {
  /** 1 − α */
  readonly level: number
  readonly alpha: number
}

export const CONFIDENCE_LEVELS: readonly ConfidenceLevel[] = [
  { level: 0.9, alpha: 0.1 },
  { level: 0.95, alpha: 0.05 },
  { level: 0.975, alpha: 0.025 },
  { level: 0.99, alpha: 0.01 },
]

/** Índice en CONFIDENCE_LEVELS del nivel por defecto (95 %). */
export const DEFAULT_LEVEL_INDEX = 1

/**
 * Cómo se cumple el nivel nominal 1 − α:
 * - exact: exactamente bajo el modelo (z, t y χ² con población normal);
 * - asymptotic: por el TCL, cuando n → ∞ (Wald, Wilson, Agresti–Caffo);
 * - approximate: por una aproximación de la distribución, no del TCL (Welch:
 *   t con gl de Satterthwaite).
 * Los dos últimos se aclaran junto al nivel y ofrecen «Mostrar nivel exacto».
 */
export type LevelKind = 'exact' | 'asymptotic' | 'approximate'

/** Aclaración que acompaña al nivel nominal; null si el nivel es exacto. */
export function levelNote(kind: LevelKind): string | null {
  switch (kind) {
    case 'exact':
      return null
    case 'asymptotic':
      return 'asintótico'
    case 'approximate':
      return 'aproximado'
  }
}
