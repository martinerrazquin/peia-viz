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
  /** Aclaración del nivel nominal («asintótico», «aproximado»); null si es exacto. */
  levelNote?: string | null
  /** Segunda marca opcional: el nivel exacto, cuando no coincide con el nominal (toggle de la vista). */
  reference?: CoverageReference | null
  /**
   * Textos para otros usos de la barra (tests: «Rechazan H₀», «α = 5 %»). Por
   * defecto, los de los intervalos.
   */
  labels?: BarLabels
  /** Tonos de las dos partes de la barra (clases de color). */
  tones?: readonly [string, string]
}

export interface BarLabels {
  /** Qué se cuenta: «Contienen al parámetro». */
  summary: string
  /** Sin resultados todavía: «Todavía no hay intervalos». */
  empty: string
  /** Rótulo de la marca nominal y del texto: «nivel 95 %». */
  nominal: string
}

function defaultLabels(level: number): BarLabels {
  return {
    summary: 'Contienen al parámetro',
    empty: 'Todavía no hay intervalos',
    nominal: `nivel ${formatPercent(level)}`,
  }
}

/**
 * Barra 100 % apilada: proporción de intervalos que contienen al parámetro y
 * que no. Está normalizada desde el inicio (gris con B = 0) y lleva una marca
 * fija en el nivel nominal. El texto da los valores; la barra es redundante.
 */
export function CoverageBar({
  covered,
  total,
  level,
  levelNote = null,
  reference = null,
  labels,
  tones = ['covers', 'misses'],
}: CoverageBarProps) {
  const rate = total > 0 ? covered / total : null
  const missed = total - covered
  const text = labels ?? defaultLabels(level)
  return (
    <div className="coverage">
      <p className="coverage-summary">
        {rate === null ? (
          text.empty
        ) : (
          <>
            {text.summary}: <strong>{formatPercent(rate)}</strong> ({formatInteger(covered)} de{' '}
            {formatInteger(total)})
          </>
        )}
        <span className="coverage-level">
          {' '}
          · {text.nominal}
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
          {rate !== null && covered > 0 && <div className={`coverage-fill is-${tones[0]}`} style={{ flexGrow: covered }} />}
          {rate !== null && missed > 0 && <div className={`coverage-fill is-${tones[1]}`} style={{ flexGrow: missed }} />}
        </div>
        <CoverageMarker value={level} className="is-nominal" label={text.nominal} />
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
  // En la mitad izquierda (α = 5 %) la etiqueta arranca en la marca, para no salirse de la barra.
  const side = value < 0.5 ? ' is-left-half' : ''
  return (
    <div className={`coverage-marker ${className}${side}`} style={{ left: `${value * 100}%` }}>
      <span className="coverage-marker-line" />
      <span className="coverage-marker-label">{label}</span>
    </div>
  )
}
