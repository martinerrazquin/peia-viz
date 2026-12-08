/**
 * Pie discreto de créditos (arquitectura §6.1). Debe mantenerse consistente
 * con ACKNOWLEDGMENTS.md.
 */
export function Credits() {
  return (
    <details className="credits">
      <summary>Créditos</summary>
      <div className="credits-body">
        <p>
          Visualización de desarrollo independiente para PEIA, inspirada en Seeing Theory y Online
          Statistics Education. No afiliada a dichos proyectos.
        </p>
        <ul>
          <li>
            <a href="https://seeing-theory.brown.edu/" rel="noreferrer">
              Seeing Theory
            </a>{' '}
            (Brown University): interacción directa con parámetros y representación animada del
            muestreo.
          </li>
          <li>
            <a href="https://onlinestatbook.com/" rel="noreferrer">
              Online Statistics Education: A Multimedia Course of Study
            </a>{' '}
            (Rice Virtual Lab in Statistics): secuencia población → muestra → estadístico →
            acumulación.
          </li>
        </ul>
      </div>
    </details>
  )
}
