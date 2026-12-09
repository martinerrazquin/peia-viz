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
