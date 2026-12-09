/**
 * Navegación por hash (compatible con GitHub Pages sin reescrituras del
 * servidor). No se guardan parámetros en la URL.
 */
export type Route =
  | 'home'
  | 'sampling-distributions'
  | 'confidence-intervals'
  | 'two-sample-intervals'
  | 'hypothesis-tests'
  | 'two-sample-tests'
  | 'bayesian'
  | 'gallery'

export const routeHash: Record<Exclude<Route, 'gallery'>, string> = {
  home: '#/',
  'sampling-distributions': '#/distribuciones-muestrales',
  'confidence-intervals': '#/intervalos-de-confianza',
  'two-sample-intervals': '#/intervalos-dos-poblaciones',
  'hypothesis-tests': '#/tests-de-hipotesis',
  'two-sample-tests': '#/tests-dos-poblaciones',
  bayesian: '#/estadistica-bayesiana',
}

export const routeTitle: Record<Route, string> = {
  home: 'PEIA · Visualizaciones',
  'sampling-distributions': 'Distribuciones muestrales · PEIA',
  'confidence-intervals': 'Intervalos de confianza · PEIA',
  'two-sample-intervals': 'Intervalos de confianza para dos poblaciones · PEIA',
  'hypothesis-tests': 'Tests de hipótesis · PEIA',
  'two-sample-tests': 'Tests de hipótesis para dos poblaciones · PEIA',
  bayesian: 'Estadística bayesiana · PEIA',
  gallery: 'Galería de desarrollo · PEIA',
}

/** Ruta para un hash; cualquier hash desconocido lleva al inicio. */
export function routeFor(hash: string): Route {
  if (hash === routeHash['sampling-distributions']) return 'sampling-distributions'
  if (hash === routeHash['confidence-intervals']) return 'confidence-intervals'
  if (hash === routeHash['two-sample-intervals']) return 'two-sample-intervals'
  if (hash === routeHash['hypothesis-tests']) return 'hypothesis-tests'
  if (hash === routeHash['two-sample-tests']) return 'two-sample-tests'
  if (hash === routeHash.bayesian) return 'bayesian'
  if (hash === '#galeria') return 'gallery'
  return 'home'
}
