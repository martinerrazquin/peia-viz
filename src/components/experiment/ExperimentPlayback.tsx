import { ActionButton, PlaybackControls } from '../controls/PlaybackControls'
import { formatInteger, formatNumber } from '../../core/format/number'
import { BATCH_SIZES, canStartBatch, canStep, isRunning, limitMessage, type RunState, type Speed, SPEEDS } from './runner'

export interface ExperimentActions {
  togglePlay: () => void
  step: () => void
  addBatch: (count: number) => void
  reset: () => void
  setSpeed: (speed: Speed) => void
}

interface ExperimentPlaybackProps {
  run: RunState<unknown>
  actions: ExperimentActions
  maxResults: number
  /** Sustantivo para el mensaje de límite (p. ej. «estimaciones», «intervalos»). */
  resultNoun: string
}

/** Barra de ejecución de un experimento de muestreo repetido: réplica, ciclos, lotes, reinicio y velocidad. */
export function ExperimentPlayback({ run, actions, maxResults, resultNoun }: ExperimentPlaybackProps) {
  const batch = run.batch
  const status = batch
    ? run.paused
      ? `Lote en pausa: ${formatInteger(batch.done)} de ${formatInteger(batch.total)}. «Reanudar» lo completa.`
      : `Agregando muestras: ${formatInteger(batch.done)} de ${formatInteger(batch.total)}…`
    : (limitMessage(run, maxResults, resultNoun) ?? undefined)
  return (
    <div className="playback-bar">
      <PlaybackControls
        running={isRunning(run)}
        paused={run.paused}
        canPlay={!run.limitReached}
        canStep={canStep(run)}
        stepLabel="Una muestra"
        onTogglePlay={actions.togglePlay}
        onStep={actions.step}
        onReset={actions.reset}
        speeds={SPEEDS}
        speed={run.speed}
        onSpeed={(s) => actions.setSpeed(s as Speed)}
        formatSpeed={(s) => `${formatNumber(s)}×`}
        status={status}
      >
        {BATCH_SIZES.map((size) => (
          <ActionButton key={size} onClick={() => actions.addBatch(size)} disabled={!canStartBatch(run)}>
            +{formatInteger(size)} muestras
          </ActionButton>
        ))}
      </PlaybackControls>
    </div>
  )
}
