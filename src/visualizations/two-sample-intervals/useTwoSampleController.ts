import { useEffect, useState, useSyncExternalStore } from 'react'
import { TwoSampleController } from './controller'
import type { TwoSampleState } from './state'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Crea el controlador de VIS-03 (uno por montaje de la vista) y se suscribe a su estado. */
export function useTwoSampleController(): { controller: TwoSampleController; state: TwoSampleState } {
  const [controller] = useState(() => new TwoSampleController({ reducedMotion: prefersReducedMotion() }))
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
