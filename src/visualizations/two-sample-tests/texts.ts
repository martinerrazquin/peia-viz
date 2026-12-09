/** Textos de «¿Qué estoy observando?» propios de cada test de VIS-05. */
import type { TwoSampleTestFamily } from '../../core/hypothesis/twoSampleTests'

export function testNotes(family: TwoSampleTestFamily): string[] {
  if (family === 'normal')
    return [
      'El test de Welch no supone varianzas iguales: usa s₁²/n₁ + s₂²/n₂ y compara T con una t cuyos grados de ' +
        'libertad ν̂ (Satterthwaite) se calculan con cada muestra. Por eso el valor crítico cambia de muestra en ' +
        'muestra: la curva y la región sombreada usan los grados de libertad calculados con las σ verdaderas y son ' +
        'una aproximación. Cada punto o barra toma el color de su decisión real, y algunas barras junto al borde ' +
        'quedan partidas en dos colores.',
      'Su nivel también es aproximado: con H₀ verdadera la probabilidad de rechazar queda cerca de α, pero no es ' +
        'exactamente α (mostrala con el toggle). El test bilateral rechaza exactamente cuando Δ₀ queda fuera del ' +
        'intervalo de Welch de nivel 1 − α.',
    ]
  return [
    'El test z combinado usa que, si H₀: p₁ = p₂ es cierta, las dos muestras vienen de la misma proporción, y la ' +
      'estima con todas las observaciones juntas: p̄ = (k₁ + k₂)/(n₁ + n₂). Por eso sólo sirve para H₀: p₁ = p₂. ' +
      'Si p̄ es 0 o 1 no hay variabilidad para comparar: Z = 0 y no se rechaza.',
    'Su nivel es asintótico: Z sólo toma algunos valores y la curva normal es una aproximación, así que con H₀ ' +
      'verdadera la probabilidad real de rechazar no es exactamente α (mostrala con el toggle). Como usa el ' +
      'error estándar bajo H₀, no se corresponde con los intervalos de Wald ni de Agresti–Caffo, que usan p̂₁ y p̂₂ ' +
      'por separado.',
  ]
}
