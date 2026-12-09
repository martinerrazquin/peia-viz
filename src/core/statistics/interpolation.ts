/**
 * Interpolación polinómica en nodos de Chebyshev–Lobatto con la fórmula
 * baricéntrica (estable y O(m) por evaluación). Para funciones suaves en el
 * intervalo converge muy rápido: unos 30 nodos alcanzan precisión de máquina.
 */
export function chebyshevInterpolant(f: (x: number) => number, a: number, b: number, m: number): (x: number) => number {
  if (!(b > a) || !Number.isInteger(m) || m < 2) throw new RangeError('chebyshevInterpolant: intervalo o grado inválido')
  const nodes = new Float64Array(m + 1)
  const values = new Float64Array(m + 1)
  const weights = new Float64Array(m + 1)
  for (let j = 0; j <= m; j++) {
    const x = a + ((b - a) * (1 - Math.cos((Math.PI * j) / m))) / 2
    nodes[j] = x
    values[j] = f(x)
    weights[j] = (j % 2 === 0 ? 1 : -1) * (j === 0 || j === m ? 0.5 : 1)
  }
  return (x: number) => {
    let numerator = 0
    let denominator = 0
    for (let j = 0; j <= m; j++) {
      const d = x - (nodes[j] as number)
      if (d === 0) return values[j] as number
      const w = (weights[j] as number) / d
      numerator += w * (values[j] as number)
      denominator += w
    }
    return numerator / denominator
  }
}
