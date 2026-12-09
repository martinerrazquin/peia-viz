import { easeCubicOut } from 'd3-ease'
import { useEffect, useRef, useState } from 'react'

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Valores que siguen a `target` con una transición suave (p. ej. el tope de
 * un eje, o los estadísticos de la muestra mientras el posterior cambia de
 * forma). Si el objetivo cambia a mitad de camino, arranca desde donde iba.
 * Con movimiento reducido salta directo.
 */
export function useTweenedVector(target: readonly number[], durationMs = 300): readonly number[] {
  const [value, setValue] = useState(target)
  const current = useRef(target)
  const key = target.join('|')
  useEffect(() => {
    const goal = key.split('|').map(Number)
    const from = current.current
    if (from.length === goal.length && from.every((v, i) => v === goal[i])) return
    if (prefersReducedMotion() || from.length !== goal.length || !from.every(Number.isFinite)) {
      current.current = goal
      setValue(goal)
      return
    }
    const start = performance.now()
    let handle = requestAnimationFrame(function step(now) {
      // La marca de tiempo del cuadro puede ser anterior a `start`: sin el recorte, t < 0 haría que la
      // curva de aceleración pase por debajo del valor inicial (p. ej. un n negativo).
      const t = Math.min(1, Math.max(0, (now - start) / durationMs))
      const eased = easeCubicOut(t)
      const next = goal.map((g, i) => (t === 1 ? g : (from[i] as number) + (g - (from[i] as number)) * eased))
      current.current = next
      setValue(next)
      if (t < 1) handle = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(handle)
  }, [key, durationMs])
  return value
}

/** Un solo valor con transición suave (ver useTweenedVector). */
export function useTweened(target: number, durationMs = 300): number {
  return useTweenedVector([target], durationMs)[0] as number
}
