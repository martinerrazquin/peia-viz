/**
 * Raíz de una función monótona dentro de un intervalo que la encierra:
 * Newton protegido por bisección.
 */

const EPSILON = Number.EPSILON
const MAX_ITERATIONS = 300

/**
 * Busca x en [lower, upper] con g(x) = 0. Requiere que g sea monótona y que
 * g(lower) y g(upper) tengan signos opuestos (o que alguno sea 0).
 *
 * Cada paso de Newton que caería fuera del intervalo vigente se reemplaza por
 * una bisección, así que nunca diverge. Termina cuando el paso es del orden del
 * redondeo de x.
 */
export function solveMonotone(
  g: (x: number) => number,
  derivative: (x: number) => number,
  lower: number,
  upper: number,
  initial: number,
): number {
  let lo = lower
  let hi = upper
  const gLo = g(lo)
  if (gLo === 0) return lo
  const gHi = g(hi)
  if (gHi === 0) return hi
  if (Math.sign(gLo) === Math.sign(gHi)) {
    throw new RangeError(`solveMonotone: el intervalo [${lower}, ${upper}] no encierra una raíz`)
  }
  const signLo = Math.sign(gLo)
  let x = initial > lo && initial < hi ? initial : 0.5 * (lo + hi)
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const gx = g(x)
    if (gx === 0) return x
    if (Math.sign(gx) === signLo) lo = x
    else hi = x
    let next = x - gx / derivative(x)
    if (!(next > lo && next < hi)) next = 0.5 * (lo + hi)
    const tolerance = 2 * EPSILON * Math.abs(next) + Number.MIN_VALUE
    if (Math.abs(next - x) <= tolerance || hi - lo <= tolerance) return next
    x = next
  }
  return x
}
