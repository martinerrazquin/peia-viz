/**
 * Navegación por hash (compatible con GitHub Pages sin reescrituras del
 * servidor). No se guardan parámetros en la URL.
 */
export type Route = 'home' | 'sampling-distributions' | 'gallery'

export const routeHash: Record<Exclude<Route, 'gallery'>, string> = {
  home: '#/',
  'sampling-distributions': '#/distribuciones-muestrales',
}

export const routeTitle: Record<Route, string> = {
  home: 'PEIA · Visualizaciones',
  'sampling-distributions': 'Distribuciones muestrales · PEIA',
  gallery: 'Galería de desarrollo · PEIA',
}

/** Ruta para un hash; cualquier hash desconocido lleva al inicio. */
export function routeFor(hash: string): Route {
  if (hash === routeHash['sampling-distributions']) return 'sampling-distributions'
  if (hash === '#galeria') return 'gallery'
  return 'home'
}
