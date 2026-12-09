/**
 * Bloque de resultados de un test repetido (VIS-04, VIS-05): gráfico del
 * estadístico, barra de rechazos con α y la probabilidad exacta opcional,
 * línea de estado (H₀ verdadera o falsa) y toggle.
 */
import { Checkbox } from '../controls/Checkbox'
import { CoverageBar } from '../intervals/CoverageBar'
import { formatInteger, formatPercent } from '../../core/format/number'
import { StatisticPlot, type StatisticPlotProps } from './StatisticPlot'

export interface TestResultsProps {
  plotRef: React.Ref<HTMLDivElement>
  plot: StatisticPlotProps
  total: number
  rejected: number
  alpha: number
  /** «asintótico» o «aproximado» junto a α, o null si el nivel es exacto. */
  levelNote: string | null
  /** Marca de probabilidad exacta de rechazar (toggle activo), o null. */
  exact: { value: number; label: string } | null
  nullIsTrue: boolean
  /** Valor verdadero del parámetro, en texto plano (p. ej. «μ = 1»). */
  truthText: string
  /** ¿Se ofrece el toggle? (no con θ = θ₀ en un test exacto, donde vale α). */
  offersExact: boolean
  showExact: boolean
  onShowExact: (show: boolean) => void
}

export function TestResults(props: TestResultsProps) {
  const { alpha, total } = props
  return (
    <section className="stage" aria-labelledby="stage-statistic">
      <div className="stage-head">
        <h2 id="stage-statistic">Distribución del estadístico</h2>
        <span className="counter tabular">
          Muestras generadas: <strong>{formatInteger(total)}</strong>
        </span>
      </div>
      <div ref={props.plotRef}>
        <StatisticPlot {...props.plot} />
      </div>
      <CoverageBar
        covered={props.rejected}
        total={total}
        level={alpha}
        labels={{ summary: 'Rechazan H₀', empty: 'Todavía no hay tests', nominal: `α = ${formatPercent(alpha)}` }}
        levelNote={props.levelNote}
        tones={['rejects', 'keeps']}
        reference={props.exact}
      />
      <p className="test-status">
        {props.nullIsTrue ? (
          <>
            <strong>H₀ es verdadera</strong> ({props.truthText}): cada rechazo es un error de tipo I.
          </>
        ) : (
          <>
            <strong>H₀ es falsa</strong> ({props.truthText}): cada rechazo es correcto; la proporción de rechazos estima
            la potencia.
          </>
        )}
      </p>
      {props.offersExact && (
        <div className="theory-row">
          <Checkbox id="show-exact" checked={props.showExact} onChange={props.onShowExact}>
            Mostrar probabilidad exacta de rechazar
          </Checkbox>
        </div>
      )}
    </section>
  )
}
