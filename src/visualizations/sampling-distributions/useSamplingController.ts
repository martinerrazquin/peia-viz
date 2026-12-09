import { useEffect, useState, useSyncExternalStore } from 'react'
import { SamplingController } from './controller'
import type { FrameState, SamplingState } from './state'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Crea el controlador de VIS-01 (uno por montaje de la vista) y se suscribe a su estado. */
export function useSamplingController(): { controller: SamplingController; state: SamplingState } {
  const [controller] = useState(() => new SamplingController({ reducedMotion: prefersReducedMotion() }))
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

/** Progreso de la animación (sólo lo usan los componentes que se mueven en cada cuadro). */
export function useFrame(controller: SamplingController): FrameState | null {
  return useSyncExternalStore(controller.subscribeFrame, controller.getFrame)
}
