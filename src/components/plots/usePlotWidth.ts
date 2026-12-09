import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Ancho disponible del contenedor (px), actualizado con ResizeObserver.
 * Los gráficos de una vista comparten el mismo ancho y márgenes.
 */
export function usePlotWidth<T extends HTMLElement>(fallback = 720) {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setWidth(Math.max(240, Math.floor(el.getBoundingClientRect().width)))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}
