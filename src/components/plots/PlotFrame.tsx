import { type ReactNode, useId } from 'react'
import { PLOT_MARGIN } from './layout'

interface PlotFrameProps {
  width: number
  height: number
  /** Título accesible del gráfico. */
  title: string
  /** Descripción accesible con los valores esenciales. */
  description: string
  children: ReactNode
}

/** SVG con título/descripción accesibles y el grupo interior ya trasladado a los márgenes. */
export function PlotFrame({ width, height, title, description, children }: PlotFrameProps) {
  const id = useId()
  return (
    <svg
      className="plot"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-labelledby={`${id}-t ${id}-d`}
    >
      <title id={`${id}-t`}>{title}</title>
      <desc id={`${id}-d`}>{description}</desc>
      <g transform={`translate(${PLOT_MARGIN.left},${PLOT_MARGIN.top})`}>{children}</g>
    </svg>
  )
}
