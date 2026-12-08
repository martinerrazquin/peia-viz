/**
 * Fuente de números aleatorios uniformes en [0, 1).
 *
 * El motor estadístico recibe siempre la fuente de forma explícita: en
 * producción se usa la del navegador (sin semilla visible ni persistida); en
 * los tests se inyecta una fuente determinista.
 */
export type RandomSource = () => number

/** Fuente de producción. */
export const browserRandom: RandomSource = () => Math.random()
