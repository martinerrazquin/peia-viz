/**
 * Funciones especiales exactas para los argumentos que usa el proyecto.
 *
 * Las referencias teóricas sólo necesitan Γ en enteros y semienteros
 * (χ² con ν = n − 1 grados de libertad) y factoriales hasta n ≤ 500. En esos
 * puntos log Γ se obtiene sumando logaritmos, sin aproximaciones (Lanczos,
 * Stirling) ni dependencias externas. Las tablas se extienden a demanda.
 */

const LOG_SQRT_PI = 0.5 * Math.log(Math.PI)

/** logFactorialTable[k] = log(k!) */
const logFactorialTable: number[] = [0]
/** logHalfTable[k] = log Γ(k + 1/2) */
const logHalfTable: number[] = [LOG_SQRT_PI]

/** Límite de seguridad para las tablas (muy por encima de lo que usa VIS-01). */
const MAX_TABLE = 1_000_000

function ensure(table: number[], k: number, step: (i: number) => number): void {
  if (k > MAX_TABLE) throw new RangeError(`Argumento demasiado grande para la tabla: ${k}`)
  for (let i = table.length; i <= k; i++) {
    table.push((table[i - 1] as number) + step(i))
  }
}

/** log(k!) para k entero ≥ 0. */
export function logFactorial(k: number): number {
  if (!Number.isInteger(k) || k < 0) throw new RangeError(`logFactorial requiere un entero ≥ 0: ${k}`)
  ensure(logFactorialTable, k, (i) => Math.log(i))
  return logFactorialTable[k] as number
}

/**
 * log Γ(x) para x > 0 entero o semientero (2x entero).
 * Γ(k) = (k−1)!;  Γ(k + 1/2) = √π · ∏_{i=1}^{k} (i − 1/2).
 */
export function logGammaHalfInteger(x: number): number {
  const twice = 2 * x
  if (!(x > 0) || !Number.isInteger(twice)) {
    throw new RangeError(`logGammaHalfInteger requiere x > 0 entero o semientero: ${x}`)
  }
  if (Number.isInteger(x)) return logFactorial(x - 1)
  const k = (twice - 1) / 2 // x = k + 1/2
  ensure(logHalfTable, k, (i) => Math.log(i - 0.5))
  return logHalfTable[k] as number
}

/** log C(n, k) para enteros 0 ≤ k ≤ n. */
export function logBinomialCoefficient(n: number, k: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || k > n) {
    throw new RangeError(`logBinomialCoefficient requiere 0 ≤ k ≤ n enteros: n=${n}, k=${k}`)
  }
  return logFactorial(n) - logFactorial(k) - logFactorial(n - k)
}
