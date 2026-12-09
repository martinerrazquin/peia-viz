/**
 * Reloj de animación cancelable. El controlador avanza su estado con los
 * milisegundos transcurridos; en tests se usa un reloj manual (sin demoras
 * reales).
 */
export interface AnimationClock {
  /** Comienza a emitir ticks (si ya estaba corriendo, no hace nada). */
  start(onTick: (dtMs: number) => void): void
  stop(): void
  readonly running: boolean
}

/** Reloj basado en requestAnimationFrame (navegador). */
export function createRafClock(): AnimationClock {
  let handle: number | null = null
  let last = 0
  let callback: ((dt: number) => void) | null = null
  const frame = (now: number) => {
    const dt = now - last
    last = now
    handle = requestAnimationFrame(frame)
    callback?.(dt)
  }
  return {
    start(onTick) {
      callback = onTick
      if (handle !== null) return
      last = performance.now()
      handle = requestAnimationFrame(frame)
    },
    stop() {
      if (handle !== null) cancelAnimationFrame(handle)
      handle = null
      callback = null
    },
    get running() {
      return handle !== null
    },
  }
}

/** Reloj manual para tests: `advance(ms)` emite ticks de `stepMs`. */
export function createManualClock(stepMs = 16): AnimationClock & { advance(ms: number): void } {
  let callback: ((dt: number) => void) | null = null
  return {
    start(onTick) {
      callback = onTick
    },
    stop() {
      callback = null
    },
    get running() {
      return callback !== null
    },
    advance(ms: number) {
      let left = ms
      while (left > 0 && callback) {
        const dt = Math.min(stepMs, left)
        left -= dt
        callback(dt)
      }
    },
  }
}
