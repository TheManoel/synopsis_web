---
name: project_groups_rotation
description: "Página Grupos y rotación: RRG por universo (sectores/industrias EE. UU. y Europa, temáticas), exceso vs índice, composición interna del grupo seleccionado; decisiones y límites"
metadata:
  type: project
---

# Grupos y rotación

- **Estado**: hecha el 2026-11-24 (`/grupos`), datos reales. Front en la rama `feature/grupos-rotacion`; core en `feature/synopsis`.
- **Leer si**: tocas `/grupos`, el RRG, `rotation.yaml` o quieres añadir un universo de grupos
- **Código**: front `src/pages/GroupsPage.tsx`, `src/components/charts/RotationMap.tsx`,
  `src/lib/rotation.ts`; core `src/core/markets/services/group_rotation.py`,
  `src/applications/synopsis/rotation_service.py`, `config/markets/rotation.yaml`,
  `src/core/composition/services/constituents.py`

**Universos**: 5 en `rotation.yaml`, cada uno con su RRG semanal (canónico, calibrado) y diario
de `config/spread_analyses` e índice de referencia. Etiquetas en español por ticker en el mismo YAML.

**Composición interna** (2026-11-29, sustituyó a la tarjeta de participación por taxonomía):
el grupo seleccionado desglosado en los holdings de su ETF (`ods.etf_holding`, los 5 universos
los tienen). Por valor: peso **declarado** (sin renormalizar: LIT cubre el 35% y se ve 35%),
retorno, vs ETF y contribución (peso × retorno). Ventana anclada en las barras del propio ETF.
Resumen: retorno del ETF frente a Σ contribuciones, cuántos baten al ETF (y su peso), cuántos
suben, top-5 y N efectivo (1/Σw²). Avisos: cobertura < 95%, informe > 120 días, valores sin
precio (se nombran), divisa de cotización ≠ la del ETF (EU: CHF, GBp, SEK…).
La participación líder/rezagado por grupo sigue en Fuerza relativa (`GroupTable`).
Añadir un universo = una entrada en el YAML (el test `test_synopsis_rotation_catalog` lo valida).

**Dos referencias, a propósito y declaradas**: el RRG mide cada grupo frente a la cesta
leave-one-out del resto de grupos; la tabla de exceso y la línea relativa, frente al índice
(S&P 500 / STOXX 600). Pueden discrepar; la página lo explica.

**Decisiones de diseño**:
- Más grupos (11–19) que tonos categóricos (8) → identidad por etiqueta directa (nombre o
  ticker; ticker por defecto con >12 grupos o pantalla estrecha), colas neutras, y el color de
  la cabeza = cuadrante (estado, tokens up/warn/down/accent, siempre con su nombre al lado).
- Eje ajustado a lo visible e incluyendo 100; al reproducir se congela al de toda la ventana.
- El core manda el cuadrante de cada punto de la cola: el reproductor no recalcula nada.

**Límites**:
- Composición: huecos de ingesta de un componente pesado se ven como "sin precio"
  (2026-11-29: `ROG@XSWX` sin barras desde 2026-05-18 = 16,8% de STW; `FERG@XLON` desde
  2026-07-17 = 8,7% de PHO, Ferguson cotiza ya en EE. UU.).
- Temáticas: ~13 s la primera vez (18 ETF). Caché TTL 15 min por (universo, timeframe, día).
- La barra semanal de la semana en curso se marca en formación (`bar_in_progress` + aviso).
- Señales de rotación: sin ventaja medida por sí solas (nota en `signals_note`).
- Composición: pesos del último informe aplicados a toda la ventana (aproximado, avisado).
