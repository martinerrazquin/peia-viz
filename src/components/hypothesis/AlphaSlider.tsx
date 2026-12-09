import { StepSlider } from '../controls/StepSlider'
import { formatPercent } from '../../core/format/number'
import { CONFIDENCE_LEVELS } from '../../core/intervals/levels'

/** α en orden creciente (los niveles se guardan como 1 − α, de mayor a menor). */
const ALPHAS = CONFIDENCE_LEVELS.map((l) => l.alpha).sort((a, b) => a - b)

/** Slider del nivel de significación: 1 · 2,5 · 5 · 10 %. Informa el índice en CONFIDENCE_LEVELS. */
export function AlphaSlider({ alpha, onChange }: { alpha: number; onChange: (levelIndex: number) => void }) {
  return (
    <StepSlider
      id="alpha"
      symbolTex="\alpha"
      label="Nivel de significación α"
      values={ALPHAS}
      value={alpha}
      format={(v) => formatPercent(v)}
      onChange={(v) => onChange(CONFIDENCE_LEVELS.findIndex((l) => l.alpha === v))}
    />
  )
}
