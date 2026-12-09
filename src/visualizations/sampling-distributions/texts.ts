/**
 * Frases contextuales (texto original) por estimador, sólo dentro de la
 * explicación colapsable. Sin derivaciones ni paneles de propiedades.
 */
import type { Family } from '../../core/distributions/registry'

const notes: Record<string, string> = {
  'normal/mean': 'La media muestral usa todas las observaciones con el mismo peso; al aumentar n, sus estimaciones se concentran alrededor de μ.',
  'normal/median': 'Con datos normales la mediana también se ubica alrededor de μ, pero sus estimaciones varían más que las de la media.',
  'normal/variance-corrected': 'Dividir por n − 1 compensa que los desvíos se miden respecto de x̄ y no de μ: en promedio, s² coincide con σ².',
  'normal/variance-mle': 'Dividir por n da estimaciones que, en promedio, quedan por debajo de σ²; la diferencia se nota más con n chico.',
  'bernoulli/mean': 'La proporción muestral sólo puede tomar los valores 0, 1/n, 2/n, …, 1: su distribución es discreta. Con p = 0 o p = 1 todas las muestras dan el mismo resultado.',
  'uniform/max': 'El máximo muestral nunca supera θ, por eso sus estimaciones tienden a quedar por debajo del valor verdadero.',
  'uniform/max-corrected': 'El máximo corregido agranda el máximo en el factor (n + 1)/n: puede superar θ y, en promedio, coincide con θ.',
  'uniform/twice-mean': 'Dos veces la media también se ubica alrededor de θ, pero puede dar valores imposibles: menores que el mayor dato observado.',
  'exponential/reciprocal-mean': 'Con n chico, λ̂ puede tomar valores muy grandes (cola derecha pesada): algunas estimaciones quedan fuera del eje y se cuentan en el borde.',
  'exponential/reciprocal-mean-corrected': 'Usar n − 1 en lugar de n corrige el sesgo de λ̂: en promedio, λ̃ coincide con λ.',
}

export function estimatorNote(family: Family, estimatorId: string): string | null {
  return notes[`${family}/${estimatorId}`] ?? null
}
