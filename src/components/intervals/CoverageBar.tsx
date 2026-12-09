import { formatInteger, formatPercent } from '../../core/format/number'
import './intervals.css'

export interface CoverageReference {
  /** Nivel exacto: probabilidad de cobertura real (p. ej. la de Wald, con la Binomial). */
  value: number
  label: string
}

interface CoverageBarProps {
  /** Intervalos que contienen al parámetro. */
  covered: number
  /** Intervalos generados (B). */
  total: number
  /** Nivel nominal 1 − α. */
  level: number
  /** El nivel nominal sólo vale asintóticamente (Wald, Wilson): se aclara en el texto. */
  /** Aclaración del nivel nominal («asintótico», «aproximado»); null si es exacto. */
  levelNote?: string | null
  /** Segunda marca opcional: el nivel exacto, cuando no coincide con el nominal (toggle de la vista). */
  reference?: CoverageReference | null
}

/**
 * Barra 100 % apilada: proporción de intervalos que contienen al parámetro y
 * que no. Está normalizada desde el inicio (gris con B = 0) y lleva una marca
 * fija en el nivel nominal. El texto da los valores; la barra es redundante.
 */
export function CoverageBar({ covered, total, level, levelNote = null, reference = null }: CoverageBarProps) {
  const rate = total > 0 ? covered / total : null
  const missed = total - covered
  return (
    <div className="coverage">
      <p className="coverage-summary">
        {rate === null ? (
          'Todavía no hay intervalos'
        ) : (
          <>
            Contienen al parámetro: <strong>{formatPercent(rate)}</strong> ({formatInteger(covered)} de{' '}
            {formatInteger(total)})
          </>
        )}
        <span className="coverage-level">
          {' '}
          · nivel {formatPercent(level)}
          {levelNote && ` (${levelNote})`}
        </span>
        {reference && (
          <span className="coverage-level">
            {' '}
            · {reference.label} {formatPercent(reference.value)}
          </span>
        )}
      </p>
      <div className={`coverage-track${rate === null ? ' is-empty' : ''}`} aria-hidden="true">
        <div className="coverage-fills">
          {rate !== null && covered > 0 && <div className="coverage-fill is-covers" style={{ flexGrow: covered }} />}
          {rate !== null && missed > 0 && <div className="coverage-fill is-misses" style={{ flexGrow: missed }} />}
        </div>
        <CoverageMarker value={level} className="is-nominal" label={`nivel ${formatPercent(level)}`} />
        {reference && (
          <CoverageMarker
            value={reference.value}
            className="is-reference"
            label={`${reference.label} ${formatPercent(reference.value)}`}
          />
        )}
      </div>
    </div>
  )
}

/** Marca vertical sobre la barra; la etiqueta termina en la marca (arriba la nominal, abajo la de referencia). */
function CoverageMarker({ value, className, label }: { value: number; className: string; label: string }) {
  return (
    <div className={`coverage-marker ${className}`} style={{ left: `${value * 100}%` }}>
      <span className="coverage-marker-line" />
      <span className="coverage-marker-label">{label}</span>
    </div>
  )
}
