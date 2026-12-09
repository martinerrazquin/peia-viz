import { useEffect, useState, useSyncExternalStore } from 'react'
import { TestsController } from './controller'
import type { TestsState } from './state'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Crea el controlador de VIS-04 (uno por montaje de la vista) y se suscribe a su estado. */
export function useTestsController(): { controller: TestsController; state: TestsState } {
  const [controller] = useState(() => new TestsController({ reducedMotion: prefersReducedMotion() }))
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => controller.setReducedMotion(media.matches)
    media.addEventListener('change', onChange)
    return () => {
      media.removeEventListener('change', onChange)
      controller.dispose()
    }
  }, [controller])
  const state = useSyncExternalStore(controller.subscribe, controller.getState)
  return { controller, state }
}
