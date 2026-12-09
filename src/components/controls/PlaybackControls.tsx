import type { ReactNode } from 'react'

interface ActionButtonProps {
  onClick: () => void
  disabled?: boolean
  primary?: boolean
  children: ReactNode
}

/**
 * Botón que, al quedar inhabilitado, usa aria-disabled en lugar de disabled:
 * así no pierde el foco del teclado cuando cambia de estado (p. ej. «Una
 * muestra» durante un lote) y sigue siendo anunciado como no disponible.
 */
export function ActionButton({ onClick, disabled = false, primary = false, children }: ActionButtonProps) {
  return (
    <button
      type="button"
      className={`button${primary ? ' button-primary' : ''}`}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onClick()
      }}
    >
      {children}
    </button>
  )
}

export interface PlaybackControlsProps {
  /** Ejecución avanzando (muestra «Pausar»). */
  running: boolean
  /** Hay ejecución pausada (muestra «Reanudar»). */
  paused: boolean
  canPlay: boolean
  canStep: boolean
  stepLabel: string
  onTogglePlay: () => void
  onStep: () => void
  onReset: () => void
  speeds: readonly number[]
  speed: number
  onSpeed: (speed: number) => void
  formatSpeed: (speed: number) => string
  /** Acciones adicionales (p. ej. lotes). */
  children?: ReactNode
  /** Mensaje de estado (p. ej. límite alcanzado). */
  status?: ReactNode
}

export function PlayIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 1.5 L10.5 6 L2.5 10.5 Z" fill="currentColor" />
    </svg>
  )
}

export function PauseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <rect x="2" y="1.5" width="3" height="9" rx="0.5" fill="currentColor" />
      <rect x="7" y="1.5" width="3" height="9" rx="0.5" fill="currentColor" />
    </svg>
  )
}

function ResetIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.2 6a3.8 3.8 0 1 0 1.1-2.7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M1.5 1.2 L1.8 4 L4.6 3.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * Barra de ejecución genérica: recibe estado y acciones; no conoce el
 * significado estadístico de una réplica.
 */
export function PlaybackControls({
  running,
  paused,
  canPlay,
  canStep,
  stepLabel,
  onTogglePlay,
  onStep,
  onReset,
  speeds,
  speed,
  onSpeed,
  formatSpeed,
  children,
  status,
}: PlaybackControlsProps) {
  const playLabel = running ? 'Pausar' : paused ? 'Reanudar' : 'Iniciar'
  return (
    <div className="playback">
      <div className="playback-actions">
        <ActionButton primary onClick={onTogglePlay} disabled={!running && !canPlay}>
          {running ? <PauseIcon /> : <PlayIcon />}
          <span>{playLabel}</span>
        </ActionButton>
        <ActionButton onClick={onStep} disabled={!canStep}>
          {stepLabel}
        </ActionButton>
        {children}
        <ActionButton onClick={onReset}>
          <ResetIcon />
          <span>Reiniciar</span>
        </ActionButton>
      </div>
      <SpeedSelector speeds={speeds} speed={speed} onSpeed={onSpeed} formatSpeed={formatSpeed} />
      {status && <div className="playback-status">{status}</div>}
    </div>
  )
}

interface SpeedSelectorProps {
  speeds: readonly number[]
  speed: number
  onSpeed: (speed: number) => void
  formatSpeed: (speed: number) => string
}

/** Selector segmentado de velocidad. */
export function SpeedSelector({ speeds, speed, onSpeed, formatSpeed }: SpeedSelectorProps) {
  return (
    <fieldset className="segmented">
      <legend>Velocidad</legend>
      {speeds.map((s) => (
        <label key={s} className={`segmented-option${s === speed ? ' is-selected' : ''}`}>
          <input type="radio" name="speed" value={s} checked={s === speed} onChange={() => onSpeed(s)} />
          <span>{formatSpeed(s)}</span>
        </label>
      ))}
    </fieldset>
  )
}
