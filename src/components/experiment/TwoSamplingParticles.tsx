/** Partículas de muestreo de dos poblaciones en simultáneo, cada una en su columna. */
import type { PopulationGeometry } from './geometry'
import { type SamplingGeometry, SamplingParticles } from './SamplingParticles'
import type { Domain } from '../../core/plotting/domains'

/** Una columna (población + muestra), con su desplazamiento horizontal dentro de la capa. */
export interface ColumnGeometry extends SamplingGeometry {
  offsetX: number
}

interface TwoSamplingParticlesProps {
  progress: number
  observations: readonly [readonly number[], readonly number[]]
  columns: readonly [ColumnGeometry, ColumnGeometry]
  domain: Domain
  populations: readonly [PopulationGeometry, PopulationGeometry]
  discrete: boolean
}

export function TwoSamplingParticles({ progress, observations, columns, domain, populations, discrete }: TwoSamplingParticlesProps) {
  return columns.map((column, i) => (
    <g key={i} transform={`translate(${column.offsetX},0)`}>
      <SamplingParticles
        progress={progress}
        observations={observations[i] as readonly number[]}
        geometry={column}
        domain={domain}
        population={populations[i] as PopulationGeometry}
        discrete={discrete}
      />
    </g>
  ))
}
