/** Textos de «¿Qué estoy observando?» propios de cada test de VIS-04. */
export function testNote(testId: string): string | null {
  switch (testId) {
    case 'z-test':
      return (
        'Con σ conocida, Z = (X̄ − μ₀)/(σ/√n) tiene distribución normal estándar si H₀ es cierta. Si μ ≠ μ₀, Z ' +
        'sigue siendo normal pero corrida en δ = (μ − μ₀)√n/σ: por eso la potencia crece con n y con la distancia a ' +
        'μ₀. El test bilateral rechaza exactamente cuando μ₀ queda fuera del intervalo z de nivel 1 − α.'
      )
    case 't-test':
      return (
        'Con σ desconocida se usa s, y T = (X̄ − μ₀)/(s/√n) tiene distribución t con n − 1 grados de libertad bajo ' +
        'H₀. Si μ ≠ μ₀, T sigue una t no central: el histograma se corre y se deforma respecto de la curva. El ' +
        'test bilateral rechaza exactamente cuando μ₀ queda fuera del intervalo t de nivel 1 − α.'
      )
    case 'chi2-test':
      return (
        'X² = (n − 1)s²/σ₀² tiene distribución χ² con n − 1 grados de libertad bajo H₀. Como la χ² es asimétrica, ' +
        'en el test bilateral los dos valores críticos no están a la misma distancia del centro. Si σ² ≠ σ₀², X² se ' +
        'estira o se comprime por σ²/σ₀². El test bilateral rechaza exactamente cuando σ₀² queda fuera del ' +
        'intervalo χ² para σ² de nivel 1 − α.'
      )
    case 'score-test':
      return (
        'El test z para p usa el error estándar bajo H₀, √(p₀(1 − p₀)/n). Como p̂ sólo toma los valores k/n, Z ' +
        'también es discreto: el histograma tiene una barra por cada valor posible y la curva normal es sólo una ' +
        'aproximación. Por eso el nivel es asintótico y la probabilidad real de rechazar con H₀ verdadera no es ' +
        'exactamente α (mostrala con el toggle). El test bilateral rechaza exactamente cuando p₀ queda fuera del ' +
        'intervalo de Wilson, no del de Wald.'
      )
    default:
      return null
  }
}
