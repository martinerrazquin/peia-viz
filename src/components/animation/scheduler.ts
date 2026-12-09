/**
 * Planificador de trabajo por bloques: ejecuta una tarea por vez y cede el
 * control al navegador entre bloques (la interfaz sigue respondiendo y una
 * pausa se atiende entre bloques). En tests se usa uno manual.
 */
export interface TaskScheduler {
  /** Programa `task` para el próximo turno (reemplaza a la pendiente, si la hay). */
  schedule(task: () => void): void
  /** Descarta la tarea pendiente. */
  cancel(): void
  /** Reloj monótono en milisegundos, para el presupuesto de cada bloque. */
  now(): number
}

/**
 * Planificador del navegador con MessageChannel: cede el control sin la
 * demora mínima de setTimeout anidado, y deja pintar entre bloques.
 */
export function createBrowserScheduler(): TaskScheduler {
  let pending: (() => void) | null = null
  let channel: MessageChannel | null = null
  const run = () => {
    const task = pending
    pending = null
    task?.()
  }
  return {
    schedule(task) {
      pending = task
      if (!channel) {
        channel = new MessageChannel()
        channel.port1.onmessage = run
      }
      channel.port2.postMessage(null)
    },
    cancel() {
      pending = null
    },
    now: () => performance.now(),
  }
}

/**
 * Planificador manual para tests: `now()` avanza `msPerCall` en cada consulta
 * (bloques de tamaño determinista) y las tareas corren sólo con `runNext`/`flush`.
 */
export function createManualScheduler(msPerCall = 1) {
  let pending: (() => void) | null = null
  let time = 0
  const scheduler: TaskScheduler & {
    readonly hasPending: boolean
    runNext(): boolean
    flush(maxTasks?: number): number
  } = {
    schedule(task) {
      pending = task
    },
    cancel() {
      pending = null
    },
    now() {
      time += msPerCall
      return time
    },
    get hasPending() {
      return pending !== null
    },
    runNext() {
      const task = pending
      pending = null
      if (!task) return false
      task()
      return true
    },
    flush(maxTasks = 100_000) {
      let runs = 0
      while (runs < maxTasks && scheduler.runNext()) runs++
      return runs
    },
  }
  return scheduler
}
