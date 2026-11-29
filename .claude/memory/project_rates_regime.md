---
name: project_rates_regime
description: "Panel de Divisas y bonos ampliado para estudiar inflación y riesgo: tablero de régimen por ejes, correlación acciones–bonos, régimen de la curva, COT de divisas, percentil 5A"
metadata:
  type: project
---

# Divisas y bonos · régimen de tipos, inflación y riesgo

- **Estado**: niveles 1 y 2 hechos el 2026-11-29. Nivel 2 = migración 054 de screener_data
  (^IRX, AUDJPY=X, EURJPY=X, VTIP, EMB, BNDX + COT del Tesoro 2/5/10/30A: aliases ust2y…ust30y). Plan en 3 niveles aprobado por el
  usuario: 1) con lo que hay en BD; 2) más activos de yfinance (^IRX, AUDJPY=X...); 3) FRED
  (breakevens, tipo real, 2A/3M, OAS, IPC) en tabla nueva point-in-time.
- **Leer si**: tocas `/mercados/divisas-bonos`, el régimen, la curva o el COT de divisas
- **Código**: core `core/markets/services/rates_regime.py` (ejes y umbrales),
  `core/cot/services/positioning.py`, `applications/synopsis/rates_regime_service.py`
  (`GET /markets/rates/regime`, `GET /markets/rates/positioning`); front
  `components/markets/RatesRegime.tsx` (solo se pinta en la sección `rates_fx`)

**Ejes** (cada uno: estado, tono semántico, cifras, qué significa, cómo se lee, percentil 5A):
curva (5A vs 30A, cambio en 21 sesiones → bull/bear steepener/flattener, tijera, quieto < 5 pb),
inflación esperada (TIP/IEF), correlación S&P 500–TLT a 63 sesiones (±0,2), crédito
(HYG/IEF + HYG/LQD), MOVE por percentil (80/20), dólar (DXY), inversión 10A−3M (invertida /
desinversión reciente en 252 sesiones / normal) y carry (AUD/JPY). Tonos: risk_on, risk_off,
inflation, disinflation, neutral, unknown → el front los mapea a colores de Pill.
«Dirección» de un ratio = medias 50/200 y, con medias cruzadas, cambio a 3 meses.

**Decisiones**: el régimen lee cierres guardados (no la vela provisional). El percentil 5A de
las tarjetas es opcional en `compute_reading(percentile_window=)` para no avisar en otras
vistas con historia corta. El COT usa no comerciales en % del OI, percentil en 156 informes,
extremos ≥ 90 / ≤ 10 = contexto, no señal; la cesta `fx_usd` positiva = especuladores largos
de USD. COT del Tesoro: el neto corto de los no comerciales es el basis trade (estructural), se
lee por percentil. Tras cargar activos nuevos la API cachea el vacío: recargarla. Ver [[project_external_reports]] para la regla point-in-time del COT.
