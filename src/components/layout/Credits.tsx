/**
 * Pie discreto de créditos (arquitectura §6.1). Debe mantenerse consistente
 * con ACKNOWLEDGMENTS.md. Las licencias de terceros se generan en
 * THIRD_PARTY_NOTICES.md y el build las publica como texto.
 */
const noticesUrl = `${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt`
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
            <a href="https://seeing-theory.brown.edu/frequentist-inference/index.html" rel="noreferrer">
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
        <p>
          Se inspira sólo en ideas didácticas generales: el código, los textos y los gráficos son propios.
          Software de terceros incluido: React, D3 y KaTeX (con sus fuentes).{' '}
          <a href={noticesUrl}>Licencias de terceros</a>.
        </p>
      </div>
    </details>
  )
}
