import { useEffect, useState, useSyncExternalStore } from 'react'
import { TwoSampleTestsController } from './controller'
import type { TwoSampleTestsState } from './state'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Crea el controlador de VIS-05 (uno por montaje de la vista) y se suscribe a su estado. */
export function useTwoSampleTestsController(): { controller: TwoSampleTestsController; state: TwoSampleTestsState } {
  const [controller] = useState(() => new TwoSampleTestsController({ reducedMotion: prefersReducedMotion() }))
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
