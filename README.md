# peia-viz

Visualizaciones interactivas de probabilidad y estadística, complementarias del curso PEIA.
Es un sitio estático en español: todo se calcula en el navegador, sin backend, sin cuentas y
sin enviar ni guardar datos.

Visualizaciones publicadas:

- **Distribuciones muestrales** (estimación puntual): población → muestra → estimador →
  acumulación de estimaciones, con referencia teórica opcional. Distribuciones Normal,
  Bernoulli, Uniforme y Exponencial.
- **Intervalos de confianza** (una población): cada muestra agrega su intervalo a una pila y una
  barra muestra qué proporción contiene al parámetro. Normal: μ con σ conocida (z), μ con σ
  desconocida (t) y σ² (χ²). Bernoulli: p con Wald y con Wilson, con su nivel exacto opcional.
  Cambiar el nivel recalcula los mismos intervalos sin generar muestras nuevas.
- **Intervalos de confianza para dos poblaciones**: una muestra de cada población y un intervalo
  para la diferencia. Dos normales: μ₁ − μ₂ con Welch (gl de Satterthwaite sin redondear). Dos
  Bernoulli: p₁ − p₂ con Wald y con Agresti–Caffo. Los tres ofrecen su nivel exacto, calculado sin
  simular.
- **Tests de hipótesis** (una población): cada muestra aporta su estadístico y su decisión. Un
  gráfico compara el histograma de los estadísticos con su densidad bajo H₀ y la región de
  rechazo, y una barra muestra qué proporción rechaza H₀: errores de tipo I si H₀ es verdadera,
  potencia si es falsa. Normal: z y t para μ, χ² para σ². Bernoulli: test z (score) para p.
  Las tres alternativas; cambiar α, H₁ o el valor de H₀ recalcula sin generar muestras nuevas.
  La probabilidad exacta de rechazar (potencia o nivel real) es opcional.
- **Tests de hipótesis para dos poblaciones**: una muestra de cada población y un test para la
  diferencia, con el mismo esquema. Dos normales: Welch para μ₁ − μ₂ = Δ₀ (el crítico usa el ν̂
  de cada muestra, así que la región dibujada es aproximada y cada estadístico toma el color de
  su decisión real). Dos Bernoulli: test z combinado para H₀: p₁ = p₂. La probabilidad exacta de
  rechazar se calcula sin simular (integral doble para Welch, suma doble para el combinado).
- **Estadística bayesiana**: prior conjugada, verosimilitud y posterior para p (Beta–Bernoulli),
  μ con σ conocida (Normal–Normal) y λ (Gamma–Exponencial). En «Actualización» la muestra crece
  de a una observación, de a diez o en forma continua con «Iniciar», y el posterior se recalcula; muestra la media a posteriori,
  el MAP, el estimador de máxima verosimilitud y el intervalo de credibilidad de colas iguales.
  En «Repetición» cada muestra de tamaño n aporta su intervalo de credibilidad a una pila y una
  barra muestra qué proporción contiene al parámetro. La cobertura frecuentista exacta es
  opcional y se calcula sin simular.

## Desarrollo

Requiere Node.js (versión en `.nvmrc`) y npm. Todo se ejecuta en JavaScript/TypeScript.

```bash
npm ci                 # instalar dependencias según el lockfile
npm run dev            # servidor de desarrollo (http://localhost:5173/peia-viz/)
npm run typecheck      # verificación de tipos
npm run lint           # análisis estático (oxlint)
npm test               # pruebas (Vitest)
npm run build          # compilación estática en dist/
npm run preview        # servir dist/ bajo la subruta /peia-viz/
npm run notices        # regenerar THIRD_PARTY_NOTICES.md
npm run notices:check  # verificar que THIRD_PARTY_NOTICES.md esté al día
```

En desarrollo, `#galeria` muestra una galería de casos estáticos para revisión visual. No se
incluye en el build.

`scripts/screenshots.mjs` toma capturas con Playwright en varios tamaños de pantalla. Es solo
una herramienta de revisión: el sitio no la necesita.

## Estructura

```text
src/
  core/            matemática pura y testeable: distribuciones, muestreo, estimadores,
                   densidades exactas, cuantiles (normal, t, χ²), procedimientos de intervalos
                   de una y dos poblaciones, tests de hipótesis, modelos conjugados y
                   distribuciones Beta y Gamma, interpolación de Chebyshev, cuadratura,
                   formato de números, dominios y geometría de gráficos
  components/      piezas reutilizables: gráficos SVG, controles, reloj y planificador, KaTeX,
                   motor de réplicas, población y muestra, pila de intervalos, barra de cobertura
                   (o de rechazos), gráfico del estadístico de prueba y gráfico del posterior
  visualizations/
    sampling-distributions/   VIS-01: estado, controlador, vista y referencias teóricas
    confidence-intervals/     VIS-02: estado, controlador, vista y fórmulas
    two-sample-intervals/     VIS-03: dos poblaciones, mismo esquema que VIS-02
    hypothesis-tests/         VIS-04: tests de hipótesis, mismo esquema que VIS-02
    two-sample-tests/         VIS-05: tests para dos poblaciones (columnas de VIS-03, resultados de VIS-04)
    bayesian/                 VIS-06: actualización bayesiana y modo repetición
  pages/           página inicial
  routes.ts        navegación por hash (compatible con GitHub Pages)
```

## Publicación

El sitio se publica en GitHub Pages bajo `/peia-viz/` (`base` en `vite.config.ts`). El workflow
`.github/workflows/deploy-pages.yml` está **preparado pero sin activar**: solo corre a mano.
Antes del primer despliegue:

1. Confirmar la titularidad y la licencia del repositorio (todavía no hay `LICENSE`).
2. En *Settings → Pages*, elegir *Source: GitHub Actions*.
3. En *Actions*, ejecutar «Publicar en GitHub Pages».

El workflow verifica tipos, lint, tests y el inventario de licencias antes de compilar y
publicar.

## Créditos y licencias

- Referencias de inspiración y alcance de su uso: [ACKNOWLEDGMENTS.md](ACKNOWLEDGMENTS.md).
- Software de terceros distribuido con el sitio y sus licencias completas:
  [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). El build lo copia al sitio como
  `THIRD_PARTY_NOTICES.txt`.
- Licencia del código propio: pendiente de definir por el titular.
