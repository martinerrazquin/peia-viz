/** Textos de «¿Qué estoy observando?» propios de cada test de VIS-04. */
export function testNote(testId: string): string | null {
  switch (testId) {
    case 'z-test':
      return (
        'Con σ conocida, Z = (X̄ − μ₀)/(σ/√n) tiene distribución normal estándar si H₀ es cierta. Si μ ≠ μ₀, Z ' +
        'sigue siendo normal pero corrida en δ = (μ − μ₀)√n/σ: por eso la potencia crece con n y con la distancia a μ₀.'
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
        'en el test bilateral los dos valores críticos no están a la misma distancia del centro.'
      )
    case 'score-test':
      return (
        'El test z para p usa el error estándar bajo H₀, √(p₀(1 − p₀)/n). Su nivel es asintótico: como p̂ sólo ' +
        'toma los valores k/n, la probabilidad real de rechazar no es exactamente α. El test bilateral rechaza ' +
        'exactamente cuando p₀ queda fuera del intervalo de Wilson (no del de Wald).'
      )
    default:
      return null
  }
}
