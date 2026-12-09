import { easeCubicOut } from 'd3-ease'
import { useEffect, useRef, useState } from 'react'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Valor que sigue a `target` con una transición suave (p. ej. el tope de un
 * eje). Si el objetivo cambia a mitad de camino, arranca desde donde iba. Con
 * movimiento reducido salta directo.
 */
export function useTweened(target: number, durationMs = 300): number {
  const [value, setValue] = useState(target)
  const current = useRef(target)
  useEffect(() => {
    const from = current.current
    if (from === target) return
    if (prefersReducedMotion() || !Number.isFinite(from)) {
      current.current = target
      setValue(target)
      return
    }
    const start = performance.now()
    let handle = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / durationMs)
      const next = from + (target - from) * easeCubicOut(t)
      current.current = next
      setValue(next)
      if (t < 1) handle = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(handle)
  }, [target, durationMs])
  return value
}
