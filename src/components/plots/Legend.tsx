export type LegendSwatch =
  | 'dot'
  | 'bar'
  | 'area'
  | 'line'
  | 'dashed'
  | 'dotted'
  | 'stem'
  | 'true-value'
  | 'last'
  | 'miss'
  | 'newest'
  | 'diamond'

export interface LegendItem {
  swatch: LegendSwatch
  /** Clase de color (p. ej. 'accumulation', 'reference'). */
  tone:
    | 'population'
    | 'observation'
    | 'accumulation'
    | 'reference'
    | 'true-value'
    | 'covers'
    | 'misses'
    | 'rejects'
    | 'keeps'
    | 'rejection-area'
    | 'posterior'
    | 'credible'
    | 'prior'
    | 'likelihood'
  label: string
}

/** Leyenda compacta en HTML (el color nunca es la única pista: forma + texto). */
export function Legend({ items }: { items: readonly LegendItem[] }) {
  if (items.length === 0) return null
  return (
    <ul className="legend">
      {items.map((item) => (
        <li key={item.label} className="legend-item">
          <svg className={`legend-swatch swatch-${item.swatch} tone-${item.tone}`} width={22} height={12} aria-hidden="true">
            {item.swatch === 'dot' && <circle cx={11} cy={6} r={4} />}
            {item.swatch === 'bar' && <rect x={5} y={1} width={12} height={11} rx={1.5} />}
            {item.swatch === 'area' && <path d="M 1 12 C 6 12 7 2 11 2 C 15 2 16 12 21 12 Z" />}
            {(item.swatch === 'line' || item.swatch === 'dashed' || item.swatch === 'dotted') && (
              <line x1={1} x2={21} y1={6} y2={6} />
            )}
            {item.swatch === 'diamond' && <path d="M 11 1 l 5 5 l -5 5 l -5 -5 z" />}
            {item.swatch === 'stem' && (
              <>
                <line x1={11} x2={11} y1={12} y2={4} />
                <circle cx={11} cy={4} r={3} />
              </>
            )}
            {item.swatch === 'true-value' && <line x1={11} x2={11} y1={0} y2={12} />}
            {item.swatch === 'last' && <path d="M 11 2 l -5 9 h 10 z" />}
            {item.swatch === 'newest' && <path d="M 16 6 l -8 -5 v 10 z" />}
            {item.swatch === 'miss' && (
              <>
                <rect x={1} y={4} width={14} height={4} rx={1.5} />
                <rect x={17} y={4} width={4} height={4} />
              </>
            )}
          </svg>
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  )
}
