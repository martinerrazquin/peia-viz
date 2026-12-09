import { describe, expect, it } from 'vitest'
import { createManualClock } from '../animation/clock'
import { createManualScheduler } from '../animation/scheduler'
import { PHASE_MS, ReplicaRunner, type RunState } from './runner'

const REPLICA_MS = Object.values(PHASE_MS).reduce((a, b) => a + b, 0)

/** Host mínimo: cada réplica es un número correlativo; guarda lo incorporado. */
function setup(maxResults = 1000) {
  const clock = createManualClock(16)
  const scheduler = createManualScheduler(1)
  let next = 0
  const results: number[] = []
  const applies: { run: RunState<{ id: number }>; completed: number }[] = []
  const runner = new ReplicaRunner<{ id: number }>(
    {
      draw: () => ({ id: next++ }),
      completedCount: () => results.length,
      apply: (run, completed) => {
        results.push(...completed.map((r) => r.id))
        applies.push({ run, completed: completed.length })
      },
    },
    { clock, scheduler, maxResults },
  )
  return { runner, clock, scheduler, results, applies, drawn: () => next }
}

describe('motor de réplicas', () => {
  it('una réplica animada: se dibuja al iniciar y se incorpora una sola vez al terminar', () => {
    const { runner, clock, results, drawn } = setup()
    runner.step()
    expect(drawn()).toBe(1)
    expect(runner.state.pending?.phase).toBe('sampling')
    clock.advance(REPLICA_MS - 50)
    expect(results).toEqual([])
    clock.advance(100)
    expect(results).toEqual([0])
    expect(runner.state.pending).toBeNull()
    expect(runner.state.mode).toBe('idle')
  })

  it('la réplica incorporada no lleva la fase', () => {
    const { runner, clock, applies } = setup()
    runner.step()
    clock.advance(REPLICA_MS + 16)
    const withResult = applies.find((a) => a.completed > 0)
    expect(withResult?.run.pending).toBeNull()
  })

  it('cancel() devuelve el reposo sin publicarlo e invalida lo pendiente', () => {
    const { runner, clock, scheduler, results, applies } = setup()
    runner.addBatch(100)
    scheduler.runNext()
    const published = applies.length
    const partial = results.length
    const run = runner.cancel()
    expect(applies.length).toBe(published) // no publica: la vista lo aplica con sus resultados
    expect(run.mode).toBe('idle')
    expect(run.runId).toBe(1)
    scheduler.flush()
    clock.advance(5000)
    expect(results.length).toBe(partial)
  })

  it('respeta el límite: el lote se recorta y avisa', () => {
    const { runner, scheduler, results } = setup(30)
    runner.addBatch(100)
    scheduler.flush()
    expect(results).toHaveLength(30)
    expect(runner.state.limitReached).toBe(true)
    expect(runner.state.limitNotice).toMatch(/30 de 100/)
  })
})
