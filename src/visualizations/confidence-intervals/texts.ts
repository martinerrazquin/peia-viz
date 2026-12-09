/**
 * Textos de «¿Qué estoy observando?» propios de cada procedimiento
 * (redacción original del proyecto).
 */
export function procedureNote(procedureId: string): string | null {
  switch (procedureId) {
    case 'z-mean':
      return (
        'Con σ conocida, el margen z·σ/√n es el mismo para todas las muestras: todos los intervalos tienen el ' +
        'mismo ancho y sólo se corre su centro x̄. El nivel es exacto porque (X̄ − μ)/(σ/√n) tiene distribución ' +
        'normal estándar para cualquier n.'
      )
    case 't-mean':
      return (
        'Con σ desconocida se usa s en su lugar, y el cuantil normal se reemplaza por el de la t de Student con ' +
        'n − 1 grados de libertad. La t tiene colas más pesadas y compensa la variabilidad que agrega s: por eso ' +
        'cada intervalo tiene un ancho distinto. Con n chico la diferencia es grande (con n = 2, el cuantil 0,975 ' +
        'de la t es 12,71, frente a 1,96 de la normal). El nivel es exacto si la población es normal.'
      )
    case 'chi2-variance':
      return (
        'El intervalo para σ² se obtiene de (n − 1)S²/σ², que tiene distribución χ² con n − 1 grados de libertad. ' +
        'Como la χ² es asimétrica, el intervalo no está centrado en s². El nivel es exacto si la población es normal.'
      )
    case 'wald':
      return (
        'Wald usa la aproximación normal de p̂ con el error estándar estimado √(p̂(1 − p̂)/n). Su nivel es ' +
        'asintótico: vale cuando n es grande y p no está cerca de 0 o de 1. Con n chico o p extremo cubre bastante ' +
        'menos que lo nominal, y si la muestra no tiene éxitos (o tiene sólo éxitos) el intervalo se reduce a un ' +
        'punto. Además puede salirse de [0, 1].'
      )
    case 'wilson':
      return (
        'Wilson también se basa en la aproximación normal, pero usa el error estándar con p en lugar de p̂ y ' +
        'despeja p. El resultado queda siempre dentro de [0, 1], no se reduce a un punto y su cobertura queda ' +
        'mucho más cerca de lo nominal, aunque tampoco es exacta: su nivel también es asintótico.'
      )
    default:
      return null
  }
}
