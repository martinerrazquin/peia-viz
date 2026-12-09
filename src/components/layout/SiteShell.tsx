import type { ReactNode } from 'react'
import { routeHash } from '../../routes'
import { Credits } from './Credits'
import './layout.css'

interface SiteShellProps {
  children: ReactNode
}

/** Estructura común del sitio: encabezado mínimo, contenido y pie con créditos. */
export function SiteShell({ children }: SiteShellProps) {
  return (
    <div className="site">
      <header className="site-header">
        <a className="site-brand" href={routeHash.home}>
          PEIA · Visualizaciones
        </a>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">
        <Credits />
      </footer>
    </div>
  )
}
