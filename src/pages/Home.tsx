import { routeHash } from '../routes'
import './home.css'

interface Entry {
  href: string
  title: string
  topic: string
  description: string
}

/** Sólo se listan visualizaciones publicadas (cada una con su especificación). */
const entries: Entry[] = [
  {
    href: routeHash['sampling-distributions'],
    title: 'Distribuciones muestrales',
    topic: 'Estimación puntual',
    description:
      'Extraé muestras de una población, calculá un estimador y mirá cómo se acumulan las estimaciones. ' +
      'Compará estimadores y observá qué cambia al variar el tamaño muestral n.',
  },
  {
    href: routeHash['confidence-intervals'],
    title: 'Intervalos de confianza',
    topic: 'Estimación por intervalos',
    description:
      'Calculá un intervalo con cada muestra y mirá qué proporción contiene al parámetro. ' +
      'Cambiá el nivel de confianza y observá cómo se ensanchan o angostan los mismos intervalos.',
  },
  {
    href: routeHash['two-sample-intervals'],
    title: 'Intervalos para dos poblaciones',
    topic: 'Estimación por intervalos',
    description:
      'Compará dos poblaciones con un intervalo para la diferencia de medias (Welch) o de proporciones. ' +
      'Variá los tamaños de cada muestra y mirá cuánto cubren los intervalos.',
  },
  {
    href: routeHash['hypothesis-tests'],
    title: 'Tests para una población',
    topic: 'Tests de hipótesis',
    description:
      'Repetí un test con muchas muestras: con H₀ verdadera los rechazos son errores de tipo I; con H₀ falsa, ' +
      'su proporción estima la potencia.',
  },
  {
    href: routeHash['two-sample-tests'],
    title: 'Tests para dos poblaciones',
    topic: 'Tests de hipótesis',
    description:
      'Compará dos poblaciones con un test (Welch o proporciones) y mirá con qué frecuencia se rechaza H₀ ' +
      'cuando las poblaciones son iguales y cuando difieren.',
  },
  {
    href: routeHash.bayesian,
    title: 'Estadística bayesiana',
    topic: 'Inferencia bayesiana',
    description:
      'Combiná una prior con los datos y mirá cómo se forma la posterior a medida que llegan observaciones. ' +
      'Repetí el experimento para ver con qué frecuencia el intervalo de credibilidad contiene al parámetro.',
  },
]

export function Home() {
  return (
    <article className="home" aria-labelledby="home-title">
      <h1 id="home-title" tabIndex={-1}>
        Visualizaciones de probabilidad y estadística
      </h1>
      <p className="home-intro">
        Material interactivo complementario del curso PEIA. Todo se calcula en tu navegador: no se envían ni se
        guardan datos.
      </p>
      <ul className="home-list">
        {entries.map((e) => (
          <li key={e.href}>
            <a className="home-card" href={e.href}>
              <span className="home-card-topic">{e.topic}</span>
              <span className="home-card-title">{e.title}</span>
              <span className="home-card-description">{e.description}</span>
            </a>
          </li>
        ))}
      </ul>
    </article>
  )
}
