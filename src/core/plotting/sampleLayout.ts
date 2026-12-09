/**
 * Disposición de las observaciones de una muestra en el gráfico de muestra
 * (coordenadas interiores, en píxeles). La comparten el gráfico y la
 * animación, para que cada partícula aterrice exactamente donde queda su punto.
 */
import { fitStack } from './stacking'

export interface SampleLayoutInput {
  /** Posición x en píxeles de cada observación (NaN si está fuera del dominio). */
  xs: readonly number[]
  /** Valores (para agrupar coincidencias en modo conteo). */
  values: readonly number[]
  innerHeight: number
  discrete: boolean
}

export type SampleLayout =
  | {
      mode: 'dots'
      radius: number
      /** Centro de cada observación (null si está fuera del dominio visible). */
      positions: ({ cx: number; cy: number } | null)[]
    }
  | {
      mode: 'counts'
      /** `top`: borde superior de la barra (px interiores). */
      bars: { value: number; cx: number; count: number; height: number; top: number }[]
      positions: ({ cx: number; cy: number } | null)[]
    }

const MAX_RADIUS = 4
const MIN_RADIUS = 1.5
const COUNT_LABEL_SPACE = 16

export function layoutSample({ xs, values, innerHeight, discrete }: SampleLayoutInput): SampleLayout {
  const insideIdx: number[] = []
  xs.forEach((x, i) => {
    if (Number.isFinite(x)) insideIdx.push(i)
  })
  const insideX = insideIdx.map((i) => xs[i] as number)
  const available = innerHeight - 2
  const fit = fitStack(insideX, available, MAX_RADIUS, MIN_RADIUS)
  const positions: ({ cx: number; cy: number } | null)[] = xs.map(() => null)

  if (fit.overflow && discrete) {
    // Pilas demasiado altas (p. ej. Bernoulli con n grande): barras con conteo explícito.
    const counts = new Map<number, { cx: number; count: number }>()
    for (const i of insideIdx) {
      const v = values[i] as number
      const entry = counts.get(v) ?? { cx: xs[i] as number, count: 0 }
      entry.count++
      counts.set(v, entry)
    }
    const total = insideIdx.length
    const maxBar = innerHeight - COUNT_LABEL_SPACE
    const bars = [...counts].map(([value, { cx, count }]) => {
      const height = Math.max(2, (count / total) * maxBar)
      return { value, cx, count, height, top: innerHeight - height }
    })
    for (const i of insideIdx) positions[i] = { cx: xs[i] as number, cy: innerHeight - 3 }
    return { mode: 'counts', bars, positions }
  }

  const r = fit.radius
  // Si ni con el radio mínimo entra, se comprimen los niveles (se tocan) pero se dibujan todos.
  const spacing = fit.overflow ? (available - 2 * r) / Math.max(1, fit.height - 1) : 2 * r
  insideIdx.forEach((i, j) => {
    positions[i] = { cx: insideX[j] as number, cy: innerHeight - r - (fit.levels[j] as number) * spacing }
  })
  return { mode: 'dots', radius: r, positions }
}
