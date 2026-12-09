/**
 * Caída de una tanda nueva de observaciones: cada una parte de la población
 * (a la altura de su densidad o masa, misma x) y aterriza donde va a quedar
 * en el gráfico de la muestra. Al terminar avisa, y recién ahí la tanda se
 * suma a la muestra (y el posterior se actualiza).
 */
import { scaleLinear } from 'd3-scale'
import { easeCubicInOut } from 'd3-ease'
import { useEffect, useMemo, useState } from 'react'
import { type PopulationGeometry, sampleLayoutFor } from '../../components/experiment/geometry'
import type { SamplingGeometry } from '../../components/experiment/SamplingParticles'
import { makeLayout, PLOT_MARGIN } from '../../components/plots/layout'
import type { Domain } from '../../core/plotting/domains'
import { FALL_MS, FALL_STAGGER_MS } from './config'
import type { PendingDraw } from './state'

interface FallingObservationsProps {
  pending: PendingDraw
  /** Observaciones ya confirmadas (las nuevas se ubican después de ellas). */
  observations: readonly number[]
  geometry: SamplingGeometry
  domain: Domain
  population: PopulationGeometry
  discrete: boolean
  /** Velocidad de reproducción: 2 cae en la mitad del tiempo. */
  speed?: number
  onDone: (id: number) => void
}

export function FallingObservations({ pending, observations, geometry: g, domain, population, discrete, speed = 1, onDone }: FallingObservationsProps) {
  const [elapsed, setElapsed] = useState(0)
  // La velocidad se toma al empezar la caída: cambiarla a mitad de camino no la reinicia.
  const [rate] = useState(speed)
  const count = pending.values.length
  const total = FALL_MS + FALL_STAGGER_MS * (count - 1)

  useEffect(() => {
    const start = performance.now()
    let handle = requestAnimationFrame(function step(now) {
      const t = (now - start) * rate
      setElapsed(t)
      if (t < total) handle = requestAnimationFrame(step)
      else onDone(pending.id)
    })
    return () => cancelAnimationFrame(handle)
  }, [pending.id, total, rate, onDone])

  // Disposición final de la muestra con la tanda incluida: se calcula una vez, no en cada cuadro.
  const sample = useMemo(
    () => sampleLayoutFor(domain, [...observations, ...pending.values], discrete, g.width, g.sampleHeight),
    [domain, observations, pending.values, discrete, g.width, g.sampleHeight],
  )
  const radius = sample.mode === 'dots' ? sample.radius : 3
  const popLayout = makeLayout(g.width, g.populationHeight, domain)
  const yPop = scaleLinear().domain([0, population.yTop]).range([popLayout.innerHeight, 0])

  return (
    <svg className="animation-overlay" width={g.width} height={g.sampleTop + g.sampleHeight} aria-hidden="true">
      {pending.values.map((v, j) => {
        const end = sample.positions[observations.length + j]
        if (!end) return null
        const t = Math.min(1, Math.max(0, (elapsed - j * FALL_STAGGER_MS) / FALL_MS))
        if (t <= 0) return null
        const height = population.isPmf ? population.density(v) : Math.min(population.density(v), population.yTop)
        const startY = g.populationTop + PLOT_MARGIN.top + yPop(height)
        const endY = g.sampleTop + PLOT_MARGIN.top + end.cy
        const cy = startY + (endY - startY) * easeCubicInOut(t)
        return <circle key={j} className="particle" cx={PLOT_MARGIN.left + end.cx} cy={cy} r={radius} />
      })}
    </svg>
  )
}
