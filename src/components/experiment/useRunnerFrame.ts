import { useSyncExternalStore } from 'react'
import type { FrameState } from './runner'

interface FrameSource {
  getFrame: () => FrameState | null
  subscribeFrame: (listener: () => void) => () => void
}

/** Progreso de la animación (sólo lo usan los componentes que se mueven en cada cuadro). */
export function useRunnerFrame(source: FrameSource): FrameState | null {
  return useSyncExternalStore(source.subscribeFrame, source.getFrame)
}
