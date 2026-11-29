---
name: project_symbol_notes
description: "Notas del usuario sobre símbolos: YAML en el core, panel lateral global abierto desde cualquier vista que muestre el símbolo, página /notas; decisiones y dónde está colocado"
metadata:
  type: project
---

# Notas sobre símbolos

- **Estado**: v1 el 2026-11-29. Front en `feature/grupos-rotacion`; core en `feature/synopsis`.
- **Leer si**: añades una vista que muestra un símbolo (debe llevar su botón/marca de notas) o tocas las notas
- **Código**: core `src/core/symbols/services/notes_store.py`, `SymbolsService.notes/add_note/...`,
  rutas `/notes` en `applications/synopsis/routes.py`; front `src/components/notes/` (`NotesDrawer`,
  `NoteButton`: `NotesButton` y `NoteMark`), `src/pages/NotesPage.tsx`, `openNotes` en `src/lib/symbolNav.ts`

**La nota es del símbolo (clave `TICKER@MIC`, también `ratio:`/`spread:`), no de la página**: se lee
y escribe igual desde cualquier vista. Guardadas en `config/synopsis/user/notes.yaml` del core (como
la watchlist; sin DDL en BD). Fichero roto → aviso y **escrituras rechazadas (409)** para no
pisar las notas que aún contiene. Texto ≤ 5000, ≤ 5000 notas.

**Front**: `useNotes()` trae todas (una query, `staleTime: Infinity`, invalidada por las
mutaciones); cada vista filtra las de su clave (`useSymbolNotes`). `NotesDrawer` se monta una vez
en `Shell` y se abre con `openNotes({key,label})` (evento `synopsis:notes`, como ⌘K).
`NotesButton` (con contador) en cabeceras/paneles de detalle; `NoteMark` en filas: visible si hay
notas, si no aparece al pasar por la fila (la fila necesita la clase `group`).

**Colocado en**: cinta, Mercados (gráfico foco + filas), Símbolos (cabecera, watchlist, buscador
⌘K solo indicador), Fuerza relativa (filas, vista previa, historia del valor), Grupos (lectura +
filas), Opciones (SPX), Strategy Lab (resultado de backtest, filas del universo y del screener).

**Siguiente posible**: notas fechadas (anclar a una sesión y pintarlas en el gráfico; la
alineación al marco semanal/mensual la haría el core), etiquetas.
