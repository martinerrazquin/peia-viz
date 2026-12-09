/** Textos de «¿Qué estoy observando?» propios de cada procedimiento de VIS-03. */
export function procedureNote(procedureId: string): string | null {
  switch (procedureId) {
    case 'welch':
      return (
        'Welch no supone varianzas iguales. Usa el error estándar estimado √(s₁²/n₁ + s₂²/n₂) y aproxima la ' +
        'distribución del pivote por una t con ν̂ grados de libertad (Satterthwaite), sin redondear. Como ν̂ ' +
        'depende de s₁ y s₂, el valor crítico cambia de muestra en muestra. Su nivel es aproximado: la cobertura ' +
        'real depende de σ₁/σ₂ y de los tamaños; con muestras chicas suele quedar algo por encima de lo nominal.'
      )
    case 'wald-difference':
      return (
        'Wald usa la aproximación normal de p̂₁ − p̂₂ con el error estándar estimado (sin combinar las muestras). ' +
        'Su nivel es asintótico: con n chicos o proporciones cerca de 0 o de 1 cubre bastante menos que lo ' +
        'nominal, y si las dos muestras no tienen éxitos (o tienen sólo éxitos) el intervalo se reduce a un punto.'
      )
    case 'agresti-caffo':
      return (
        'Agresti–Caffo es Wald después de sumar un éxito y un fracaso a cada muestra: usa p̃ᵢ = (kᵢ + 1)/(nᵢ + 2) ' +
        'y ñᵢ = nᵢ + 2. Ese ajuste mínimo evita los intervalos degenerados y acerca mucho la cobertura a lo ' +
        'nominal, aunque el nivel sigue siendo asintótico.'
      )
    default:
      return null
  }
}

/** Párrafo sobre el nivel exacto, según la familia. */
export function exactLevelNote(family: 'normal' | 'bernoulli'): string {
  return family === 'normal'
    ? '«Mostrar nivel exacto» agrega a la barra la probabilidad real de que Welch contenga a μ₁ − μ₂ con los σ y ' +
        'los n elegidos. Se calcula sin simular: como X̄₁ − X̄₂ es independiente de las varianzas muestrales, ' +
        'alcanza con promediar, sobre las distribuciones χ² de s₁² y s₂², la probabilidad normal de quedar dentro ' +
        'del intervalo (una integral doble que se resuelve numéricamente). La cobertura observada se acerca a ese ' +
        'valor, no necesariamente al nivel nominal.'
    : '«Mostrar nivel exacto» agrega a la barra la probabilidad real de que este procedimiento contenga a p₁ − p₂ ' +
        'con los p y los n elegidos. Como el intervalo depende sólo de los éxitos k₁ y k₂, se calcula sin simular: ' +
        'es la suma de las probabilidades binomiales de los pares (k₁, k₂) cuyo intervalo contiene a p₁ − p₂. La ' +
        'cobertura observada se acerca a ese valor, no necesariamente al nivel nominal.'
}
