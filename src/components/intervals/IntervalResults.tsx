import type { Ref } from 'react'
import { Checkbox } from '../controls/Checkbox'
import { Math as TeX } from '../math/Math'
import { formatInteger, formatNumber } from '../../core/format/number'
import { CoverageBar } from './CoverageBar'
import { IntervalStack } from './IntervalStack'
import type { StackedInterval } from './stackLayout'
import type { Domain } from '../../core/plotting/domains'

interface IntervalResultsProps {
  /** Ref del contenedor de la pila (la animación necesita su posición). */
  stackRef?: Ref<HTMLDivElement>
  intervals: StackedInterval[]
  /** B: intervalos generados. */
  total: number
  covered: number
  domain: Domain
  parameter: number
  parameterSymbol: string
  width: number
  height: number
  maxRows: number
  /** Rótulo del eje cuando no es el de la población (σ², p₁ − p₂…). */
  axisLabel?: string
  level: number
  /** «asintótico», «aproximado» o null (nivel exacto). */
  levelNote: string | null
  /** Ancho común a todas las muestras, o null si varía. */
  fixedWidth: number | null
  averageWidth: number | null
  showTrueValue: boolean
  onShowTrueValue: (show: boolean) => void
  showExactLevel: boolean
  onShowExactLevel: (show: boolean) => void
  /** Nivel exacto calculado (sólo con el toggle activo y nivel no exacto). */
  exactLevel: number | null
  /** Fórmula del nivel exacto que acompaña al toggle. */
  exactLevelTex: string
  /** Textos para otros intervalos (credibilidad, VIS-06); por defecto, los de confianza. */
  texts?: IntervalTexts
  /** Ofrece el toggle del nivel exacto aunque el nivel nominal sea exacto (por defecto, sólo si no lo es). */
  offersExactLevel?: boolean
}

export interface IntervalTexts {
  /** Encabezado y título de la pila: «Intervalos de confianza». */
  title: string
  /** Toggle: «Mostrar nivel exacto». */
  exactToggle: string
  /** Rótulo de la marca en la barra: «nivel exacto». */
  exactReference: string
  /** Marca nominal de la barra: «nivel 95 %». */
  nominal: string
}

/** Pila de intervalos, barra de cobertura, ancho y toggles: el bloque común de VIS-02 y VIS-03. */
export function IntervalResults(props: IntervalResultsProps) {
  const offersExactLevel = props.offersExactLevel ?? props.levelNote !== null
  const texts = props.texts
  return (
    <section className="stage" aria-labelledby="stage-intervals">
      <div className="stage-head">
        <h2 id="stage-intervals">{texts?.title ?? 'Intervalos de confianza'}</h2>
        <span className="counter tabular">
          Muestras generadas: <strong>{formatInteger(props.total)}</strong>
        </span>
      </div>
      <div ref={props.stackRef}>
        <IntervalStack
          intervals={props.intervals}
          total={props.total}
          domain={props.domain}
          parameter={props.parameter}
          showParameter={props.showTrueValue}
          parameterSymbol={props.parameterSymbol}
          width={props.width}
          height={props.height}
          maxRows={props.maxRows}
          axisLabel={props.axisLabel}
          emptyMessage="Cada muestra va a agregar acá su intervalo."
          title={texts?.title}
        />
      </div>
      <CoverageBar
        covered={props.covered}
        total={props.total}
        level={props.level}
        levelNote={props.levelNote}
        reference={
          props.exactLevel === null ? null : { value: props.exactLevel, label: texts?.exactReference ?? 'nivel exacto' }
        }
        labels={
          texts
            ? { summary: 'Contienen al parámetro', empty: 'Todavía no hay intervalos', nominal: texts.nominal }
            : undefined
        }
      />
      <p className="interval-width tabular">
        {props.fixedWidth !== null ? (
          <>
            Ancho de cada intervalo: <strong>{formatNumber(props.fixedWidth)}</strong>
            <span className="interval-width-note"> (igual para todas las muestras)</span>
          </>
        ) : (
          <>
            Ancho medio de los intervalos:{' '}
            <strong>{props.averageWidth === null ? '—' : formatNumber(props.averageWidth)}</strong>
          </>
        )}
      </p>
      <div className="theory-row">
        <Checkbox id="show-true-value" checked={props.showTrueValue} onChange={props.onShowTrueValue}>
          Mostrar valor verdadero ({props.parameterSymbol})
        </Checkbox>
        {offersExactLevel && (
          <Checkbox id="show-exact-level" checked={props.showExactLevel} onChange={props.onShowExactLevel}>
            {texts?.exactToggle ?? 'Mostrar nivel exacto'}
          </Checkbox>
        )}
        {props.exactLevel !== null && (
          <span className="theory-formula exact-level-formula">
            <TeX tex={props.exactLevelTex} />
            <span className="badge">exacto</span>
          </span>
        )}
      </div>
    </section>
  )
}
