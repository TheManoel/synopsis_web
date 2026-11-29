import { ArrowUpRight, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { NoteItem } from '../components/notes/NotesDrawer'
import { Card, ErrorState, PageHeader, Skeleton, Warnings } from '../components/ui'
import { useNotes } from '../lib/api'
import { fmtFullDateTime } from '../lib/format'
import { hasSymbolPage, openNotes, openSymbolSearch, symbolPath } from '../lib/symbolNav'
import type { Note } from '../lib/types'

/** Every note on every symbol, grouped by symbol (the one written last first). */
export function NotesPage() {
  const q = useNotes()
  const [filter, setFilter] = useState('')

  const groups = useMemo(() => {
    const f = filter.trim().toLowerCase()
    const out = new Map<string, Note[]>()
    for (const n of q.data?.notes ?? []) {
      const hay = `${n.ticker} ${n.name ?? ''} ${n.key} ${n.text}`.toLowerCase()
      if (f && !hay.includes(f)) continue
      out.set(n.key, [...(out.get(n.key) ?? []), n])
    }
    return [...out.values()]
  }, [q.data, filter])

  const total = q.data?.notes.length ?? 0
  const symbols = new Set(q.data?.notes.map((n) => n.key)).size

  return (
    <div>
      <PageHeader
        eyebrow="Análisis"
        title="Notas"
        subtitle="Tus notas sobre símbolos. Se escriben y se leen desde cualquier vista donde aparezca el símbolo; aquí están todas juntas."
      >
        {total > 0 && (
          <span className="text-xs text-ink-3">
            {total} {total === 1 ? 'nota' : 'notas'} · {symbols} {symbols === 1 ? 'símbolo' : 'símbolos'}
          </span>
        )}
      </PageHeader>

      <Warnings items={q.data?.warnings ?? []} className="mb-4" />

      {q.error ? (
        <ErrorState error={q.error} />
      ) : q.isLoading ? (
        <Skeleton className="h-[320px]" />
      ) : total === 0 ? (
        <Card>
          <p className="text-sm text-ink-2">
            Aún no hay notas. Abre cualquier símbolo (por ejemplo con{' '}
            <button onClick={openSymbolSearch} className="font-medium text-accent hover:underline">
              Ctrl + K
            </button>
            ) o selecciona uno en Mercados, Fuerza relativa o el Strategy Lab, y pulsa el icono de nota.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          <label className="flex max-w-[360px] items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-ink-3 focus-within:border-accent">
            <Search size={14} aria-hidden />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filtrar por símbolo o texto"
              aria-label="Filtrar notas"
              className="w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
            />
          </label>
          {groups.length === 0 && <p className="text-xs text-ink-3">Ninguna nota coincide con «{filter}».</p>}
          <div className="grid gap-4 xl:grid-cols-2">
            {groups.map((notes) => {
              const n0 = notes[0]
              return (
                <Card
                  key={n0.key}
                  title={
                    <span className="inline-flex items-baseline gap-2">
                      {n0.ticker}
                      {n0.name && n0.name !== n0.ticker && <span className="text-xs font-normal text-ink-3">{n0.name}</span>}
                    </span>
                  }
                  subtitle={`Última nota ${fmtFullDateTime(n0.created_at)}`}
                  actions={
                    <div className="flex items-center gap-1">
                      {hasSymbolPage(n0.key) && (
                        <Link to={symbolPath(n0.key)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-accent hover:bg-accent-soft">
                          Análisis <ArrowUpRight size={12} />
                        </Link>
                      )}
                      <button
                        onClick={() => openNotes({ key: n0.key, label: n0.ticker })}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
                      >
                        <Plus size={12} /> Nota
                      </button>
                    </div>
                  }
                >
                  <ol className="space-y-2.5">
                    {notes.map((n) => (
                      <NoteItem key={n.id} note={n} />
                    ))}
                  </ol>
                </Card>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
