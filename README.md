# peia-viz
Visualizaciones relacionadas a probabilidad y estadística

## Desarrollo

Requiere Node.js y npm. Todo se ejecuta localmente en JavaScript/TypeScript, sin backend.

```bash
npm ci             # instalar dependencias según el lockfile
npm run dev        # servidor de desarrollo (http://localhost:5173/peia-viz/)
npm run typecheck  # verificación de tipos
npm run lint       # análisis estático (oxlint)
npm test           # pruebas (Vitest)
npm run build      # compilación estática en dist/
npm run preview    # servir dist/ bajo la subruta /peia-viz/
```
