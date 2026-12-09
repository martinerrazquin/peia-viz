import { useEffect, useRef, useState } from 'react'

/** Refresco de la muestra y la fórmula durante un lote: 4 veces por segundo. */
export const BATCH_REFRESH_MS = 250

/**
 * Devuelve `value` tal cual cuando `active` es false. Mientras `active` es
 * true (p. ej. durante un lote), lo actualiza a lo sumo cada `intervalMs`:
 * sirve para no redibujar en cada bloque lo que cambia demasiado rápido para
 * leerse (las muestras de n = 500 y la fórmula con números).
 */
export function useThrottledWhile<T>(value: T, active: boolean, intervalMs: number): T {
  const [shown, setShown] = useState(value)
  const lastUpdate = useRef(0)

  useEffect(() => {
    if (!active) return
    const now = performance.now()
    const wait = Math.max(0, lastUpdate.current + intervalMs - now)
    // Cada cambio de `value` reprograma el timer: al vencer se muestra el último valor recibido.
    const timer = window.setTimeout(() => {
      lastUpdate.current = performance.now()
      setShown(value)
    }, wait)
    return () => window.clearTimeout(timer)
  }, [value, active, intervalMs])

  return active ? shown : value
}
