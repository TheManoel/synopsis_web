---
name: project_portfolio
description: "Portfolio compartido, planes, backtests, diario y seguimiento manual de la cuenta"
metadata:
  type: project
---

# Portfolio

- **Estado**: 17/12/2026. Hitos 0 a 5 publicados. Metodología shared-v3.
- **Leer si**: editas las estrategias del plan, el simulador o el seguimiento de la cuenta.
- **Código**: `src/pages/SharedPortfolioPage.tsx`, `src/components/portfolios/` y `src/lib/sharedRuns.ts`.


Laboratorio → Portfolio en `/portfolio/:runId?` permite combinar estrategias de la biblioteca,
configurar la asignación y abrir informes con diario. Las reglas se crean en Strategy Lab.
`SharedPortfolioPage.tsx` integra `SharedEditor` y `SharedReport` en `components/portfolios/`.
Tipos en `lib/sharedPlans.ts` y `lib/sharedRuns.ts`. API del core en `/api/v2/portfolios/shared`.
Mantener lectura de los planes clásicos y sus informes en `/carteras` y `/strategy-lab/carteras`.

En shared-v2 el formulario añade dividendos, interés anual de la caja y modo de calendario.
El editor de estrategia permite ranking equiponderado sobre lista explícita y filtro por membresía.

shared-v3 añade `AccountEditor` con foto inicial y movimientos. El estado se recupera con
«Usar esta configuración» en el informe. Solo las ejecuciones declaradas actualizan la cuenta
observada. Los cálculos de propuestas, rendimiento y riesgos vienen del core. Los datos se
guardan en archivos privados locales. Ver `../screener_core/docs/carteras/README.md`.
