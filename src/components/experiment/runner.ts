/**
 * Motor de réplicas compartido por las visualizaciones de muestreo repetido
 * (distribuciones muestrales, intervalos de confianza, …).
 *
 * Una réplica es lo que la vista defina (una muestra y su estimación, una
 * muestra y su intervalo): el motor no conoce su significado estadístico. Se
 * ocupa de la ejecución: una réplica animada por fases, ciclos continuos,
 * pausa exacta, lotes por bloques que ceden el control al navegador, límite de
 * resultados e invalidación de trabajo pendiente al cancelar.
 *
 * El azar lo consume sólo `host.draw()`, una vez por réplica, al iniciarla.
 */
import { type AnimationClock, createRafClock } from '../animation/clock'
import { createBrowserScheduler, type TaskScheduler } from '../animation/scheduler'
import { formatInteger } from '../../core/format/number'

export type Phase = 'sampling' | 'settling' | 'computing' | 'accumulating'
export const PHASES: readonly Phase[] = ['sampling', 'settling', 'computing', 'accumulating']

/** Duración de cada fase a velocidad 1× (≈ 1,3 s por réplica). */
export const PHASE_MS: Record<Phase, number> = {
  sampling: 500,
  settling: 200,
  computing: 250,
  accumulating: 350,
}

/** Movimiento reducido: mismas etapas y orden, sin desplazamientos largos. */
export const REDUCED_MOTION_PHASE_MS: Record<Phase, number> = {
  sampling: 120,
  settling: 120,
  computing: 300,
  accumulating: 120,
}

export const SPEEDS = [0.5, 1, 2] as const
export type Speed = (typeof SPEEDS)[number]

/** Lotes disponibles (réplicas sin animación individual). */
export const BATCH_SIZES = [100, 1000] as const

/** Presupuesto de cómputo por bloque de un lote antes de ceder el control al navegador. */
export const BATCH_BLOCK_BUDGET_MS = 12

/** Límite técnico de resultados por configuración. */
export const MAX_RESULTS = 20_000

/** Máximo de observaciones reales animadas por réplica. */
export const MAX_ANIMATED_OBSERVATIONS = 40

/** Ticks largos (pestaña en segundo plano) no hacen saltar la animación. */
const MAX_TICK_MS = 100

/** idle: en reposo; step: completar una réplica y detenerse; play: ciclos continuos; batch: lote sin animación. */
export type RunMode = 'idle' | 'step' | 'play' | 'batch'

/** Lote en curso o pausado. */
export interface BatchProgress {
  /** Réplicas pedidas (+100 / +1000). */
  requested: number
  /** Réplicas que se harán (puede ser menor si se alcanza el límite). */
  total: number
  /** Réplicas ya incorporadas. */
  done: number
}

/** Estado de ejecución. Las vistas lo integran (aplanado) en su propio estado. */
export interface RunState<R> {
  /** Cambia con cada cancelación: invalida trabajo pendiente. */
  runId: number
  /** Réplica en curso (provisional, todavía no incorporada). */
  pending: (R & { phase: Phase }) | null
  mode: RunMode
  paused: boolean
  /** Lote activo (también si está pausado). */
  batch: BatchProgress | null
  limitReached: boolean
  /** Aviso cuando un lote se recortó por el límite. */
  limitNotice: string | null
  speed: Speed
  reducedMotion: boolean
}

/** Progreso de la fase actual (cambia en cada cuadro; se publica aparte del estado). */
export interface FrameState {
  phase: Phase
  /** 0–1 dentro de la fase. */
  progress: number
}

export interface RunnerHost<R> {
  /** Genera una réplica completa (consume el azar). */
  draw(): R
  /** Resultados ya incorporados (B). */
  completedCount(): number
  /**
   * Publica el nuevo estado de ejecución junto con las réplicas completadas en
   * este paso (vacío si sólo cambió la ejecución), en una única actualización.
   */
  apply(run: RunState<R>, completed: readonly R[]): void
}

export interface RunnerOptions {
  clock?: AnimationClock
  scheduler?: TaskScheduler
  maxResults?: number
  reducedMotion?: boolean
}

export function initialRunState<R>(reducedMotion: boolean, runId = 0): RunState<R> {
  return {
    runId,
    pending: null,
    mode: 'idle',
    paused: false,
    batch: null,
    limitReached: false,
    limitNotice: null,
    speed: 1,
    reducedMotion,
  }
}

export class ReplicaRunner<R extends object> {
  private run: RunState<R>
  private frame: FrameState | null = null
  private elapsed = 0
  private readonly frameListeners = new Set<() => void>()
  private readonly clock: AnimationClock
  private readonly scheduler: TaskScheduler
  readonly maxResults: number
  private readonly host: RunnerHost<R>

  constructor(host: RunnerHost<R>, options: RunnerOptions = {}) {
    this.host = host
    this.clock = options.clock ?? createRafClock()
    this.scheduler = options.scheduler ?? createBrowserScheduler()
    this.maxResults = options.maxResults ?? MAX_RESULTS
    this.run = initialRunState(options.reducedMotion ?? false)
  }

  get state(): RunState<R> {
    return this.run
  }

  // ---------- Cuadro de animación ----------

  getFrame = (): FrameState | null => this.frame

  subscribeFrame = (listener: () => void): (() => void) => {
    this.frameListeners.add(listener)
    return () => this.frameListeners.delete(listener)
  }

  dispose(): void {
    this.clock.stop()
    this.scheduler.cancel()
  }

  // ---------- Acciones ----------

  /** «Una muestra»: completa una réplica y se detiene. */
  step = (): void => {
    const s = this.run
    if (s.limitReached || (s.mode === 'play' && !s.paused)) return
    if (s.pending) {
      // Réplica pausada: se completa (sin descartarla ni generar otra) y se detiene.
      this.update({ mode: 'step', paused: false })
      this.startClock()
      return
    }
    if (s.mode !== 'idle') return
    this.update({ mode: 'step', paused: false })
    this.startReplica()
  }

  /** Inicia o reanuda ciclos continuos; si hay un lote pausado, lo termina y se detiene. */
  play = (): void => {
    const s = this.run
    if (s.mode === 'batch') {
      if (!s.paused) return
      this.update({ paused: false })
      this.scheduleBlock()
      return
    }
    if (s.limitReached || (s.mode === 'play' && !s.paused)) return
    this.update({ mode: 'play', paused: false })
    if (s.pending) this.startClock()
    else this.startReplica()
  }

  /** Congela la fase y el tiempo de animación; en lotes, se detiene entre bloques. */
  pause = (): void => {
    const s = this.run
    if (s.mode === 'idle' || s.paused) return
    this.clock.stop()
    this.scheduler.cancel()
    this.update({ paused: true })
  }

  togglePlay = (): void => {
    const s = this.run
    if (s.mode !== 'idle' && !s.paused) this.pause()
    else this.play()
  }

  /** +100 / +1000: réplicas sin animación individual, por bloques. Sólo desde reposo; no depende de la velocidad. */
  addBatch = (count: number): void => {
    const s = this.run
    if (s.mode !== 'idle' || s.pending || s.batch || s.limitReached || count <= 0) return
    const total = Math.min(count, this.maxResults - this.host.completedCount())
    this.update({ mode: 'batch', paused: false, batch: { requested: count, total, done: 0 }, limitNotice: null })
    this.scheduleBlock()
  }

  setSpeed = (speed: Speed): void => {
    this.update({ speed })
  }

  setReducedMotion = (reducedMotion: boolean): void => {
    this.update({ reducedMotion })
  }

  /**
   * Cancela toda ejecución y devuelve el estado de reposo (nuevo runId, sin
   * límite) SIN publicarlo: la vista lo aplica junto con sus resultados vacíos
   * en una sola actualización.
   */
  cancel(): RunState<R> {
    this.clock.stop()
    this.scheduler.cancel()
    this.elapsed = 0
    this.setFrame(null)
    const { speed, reducedMotion, runId } = this.run
    this.run = { ...initialRunState<R>(reducedMotion, runId + 1), speed }
    return this.run
  }

  // ---------- Interno ----------

  private update(partial: Partial<RunState<R>>, completed: readonly R[] = []): void {
    this.run = { ...this.run, ...partial }
    this.host.apply(this.run, completed)
  }

  private setFrame(frame: FrameState | null): void {
    this.frame = frame
    for (const l of this.frameListeners) l()
  }

  private startReplica(): void {
    const replica = this.host.draw()
    this.elapsed = 0
    this.update({ pending: { ...replica, phase: 'sampling' } })
    this.setFrame({ phase: 'sampling', progress: 0 })
    this.startClock()
  }

  private startClock(): void {
    this.clock.start(this.tick)
  }

  private durations(): Record<Phase, number> {
    return this.run.reducedMotion ? REDUCED_MOTION_PHASE_MS : PHASE_MS
  }

  /** Avanza la animación `dtMs` milisegundos reales (escalados por la velocidad). */
  private tick = (dtMs: number): void => {
    const s = this.run
    const pending = s.pending
    if (!pending || s.paused) {
      this.clock.stop()
      return
    }
    const durations = this.durations()
    let remaining = Math.min(dtMs, MAX_TICK_MS) * s.speed
    let phase = pending.phase
    let elapsed = this.elapsed
    for (;;) {
      const left = durations[phase] - elapsed
      if (remaining < left) {
        elapsed += remaining
        break
      }
      remaining -= left
      const next = PHASES[PHASES.indexOf(phase) + 1]
      if (!next) {
        this.commit()
        return
      }
      phase = next
      elapsed = 0
    }
    this.elapsed = elapsed
    if (phase !== pending.phase) this.update({ pending: { ...pending, phase } })
    this.setFrame({ phase, progress: elapsed / durations[phase] })
  }

  /** Incorpora la réplica en curso: exactamente un resultado más. */
  private commit(): void {
    const s = this.run
    const pending = s.pending
    if (!pending) return
    const { phase: _phase, ...replica } = pending
    const limitReached = this.host.completedCount() + 1 >= this.maxResults
    const keepPlaying = s.mode === 'play' && !limitReached
    this.elapsed = 0
    this.setFrame(null)
    this.update({ pending: null, mode: keepPlaying ? 'play' : 'idle', limitReached }, [replica as unknown as R])
    if (keepPlaying) this.startReplica()
    else this.clock.stop()
  }

  private scheduleBlock(): void {
    this.scheduler.schedule(this.runBlock)
  }

  /** Un bloque del lote: réplicas hasta agotar el presupuesto de tiempo; luego cede el control. */
  private runBlock = (): void => {
    const s = this.run
    const batch = s.batch
    if (s.mode !== 'batch' || s.paused || !batch) return
    const runId = s.runId
    const start = this.scheduler.now()
    const completed: R[] = []
    let done = batch.done
    while (done < batch.total) {
      completed.push(this.host.draw())
      done++
      if (this.scheduler.now() - start >= BATCH_BLOCK_BUDGET_MS) break
    }
    if (this.run.runId !== runId) return // cancelado mientras se calculaba: se descarta
    const finished = done >= batch.total
    const limitReached = this.host.completedCount() + completed.length >= this.maxResults
    const shortfall = finished && batch.total < batch.requested
    this.update(
      {
        batch: finished ? null : { ...batch, done },
        mode: finished ? 'idle' : 'batch',
        limitReached,
        limitNotice: shortfall
          ? `Se agregaron ${formatInteger(batch.total)} de ${formatInteger(batch.requested)} muestras: se alcanzó el límite.`
          : null,
      },
      completed,
    )
    if (!finished) this.scheduleBlock()
  }
}

// ---------- Selectores ----------

/** ¿Hay ejecución avanzando (no pausada)? */
export function isRunning(s: RunState<unknown>): boolean {
  return s.mode !== 'idle' && !s.paused
}

/** ¿Se puede iniciar un lote? Sólo desde reposo, sin réplica ni lote pendiente. */
export function canStartBatch(s: RunState<unknown>): boolean {
  return s.mode === 'idle' && s.pending === null && s.batch === null && !s.limitReached
}

/** ¿Se puede pedir «Una muestra»? No durante Play continuo ni durante un lote (aunque esté pausado). */
export function canStep(s: RunState<unknown>): boolean {
  if (s.limitReached || s.batch !== null) return false
  return !(s.mode !== 'idle' && !s.paused)
}

/** Mensaje de límite alcanzado (también se anuncia al detenerse). */
export function limitMessage(run: RunState<unknown>, maxResults: number, noun = 'resultados'): string | null {
  if (!run.limitReached) return null
  const prefix = run.limitNotice ? `${run.limitNotice} ` : ''
  return `${prefix}Se alcanzó el límite de ${formatInteger(maxResults)} ${noun}. Reiniciá para continuar.`
}
