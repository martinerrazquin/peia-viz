import katex from 'katex'
import 'katex/dist/katex.min.css'
import { useMemo } from 'react'

interface MathProps {
  /** Expresión LaTeX. Sólo se pasan expresiones generadas por la aplicación. */
  tex: string
  /** Modo bloque (centrado, en su propia línea). Por defecto, en línea. */
  display?: boolean
  className?: string
}

/**
 * Fórmula matemática renderizada con KaTeX. KaTeX genera HTML visible y
 * MathML oculto para lectores de pantalla.
 */
export function Math({ tex, display = false, className }: MathProps) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        output: 'htmlAndMathml',
        strict: 'warn',
      }),
    [tex, display],
  )
  const Tag = display ? 'div' : 'span'
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />
}
