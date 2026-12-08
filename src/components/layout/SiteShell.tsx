import type { ReactNode } from 'react'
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
        <span className="site-brand">PEIA · Visualizaciones</span>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">
        <Credits />
      </footer>
    </div>
  )
}
