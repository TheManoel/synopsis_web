import clsx from 'clsx'
import { ArrowUpRight, Pencil, StickyNote, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAddNote, useDeleteNote, useSymbolNotes, useUpdateNote } from '../../lib/api'
import { fmtFullDateTime } from '../../lib/format'
import { errorText } from '../../lib/strategyForm'
import { hasSymbolPage, symbolPath, type NotesTarget } from '../../lib/symbolNav'
import type { Note } from '../../lib/types'
import { ErrorState, Skeleton, Warnings } from '../ui'

const textareaCls =
  'w-full resize-y rounded-lg border border-line bg-surface-2 px-2.5 py-2 text-[13px] leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-3 focus:border-accent disabled:opacity-50'

const btnCls = 'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50'
const primaryBtn = clsx(btnCls, 'bg-accent text-canvas hover:opacity-90')
const quietBtn = clsx(btnCls, 'text-ink-2 hover:bg-surface-2 hover:text-ink')

/** Ctrl/⌘+Enter saves, Esc cancels (and does not close the panel). */
const keys = (save: () => void, cancel?: () => void) => (e: React.KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault()
    save()
  } else if (e.key === 'Escape' && cancel) {
    e.stopPropagation()
    cancel()
  }
}

/** The side panel with a symbol's notes, opened from any view that shows the symbol
 *  (`openNotes`). Mounted once, in the shell. */
export function NotesDrawer() {
  const [target, setTarget] = useState<NotesTarget | null>(null)
  const { pathname } = useLocation()

  useEffect(() => {
    const onOpen = (e: Event) => setTarget((e as CustomEvent<NotesTarget>).detail)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setTarget(null)
    window.addEventListener('synopsis:notes', onOpen)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('synopsis:notes', onOpen)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // Navigating elsewhere closes it, except to the symbol's own page (its link here).
  const opened = useRef(pathname)
  useEffect(() => {
    if (target && pathname !== opened.current && pathname !== symbolPath(target.key)) setTarget(null)
    opened.current = pathname
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!target) return null
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onMouseDown={() => setTarget(null)}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Notas de ${target.label ?? target.key}`}
        className="flex h-full w-full max-w-[420px] flex-col border-l border-line bg-surface shadow-[var(--shadow)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <Panel key={target.key} target={target} onPage={pathname === symbolPath(target.key)} close={() => setTarget(null)} />
      </aside>
    </div>
  )
}

function Panel({ target, onPage, close }: { target: NotesTarget; onPage: boolean; close: () => void }) {
  const q = useSymbolNotes(target.key)
  const label = target.label ?? q.notes[0]?.ticker ?? target.key
  const name = q.notes[0]?.name
  return (
    <>
      <header className="flex items-start gap-3 border-b border-line px-5 py-4">
        <StickyNote size={18} className="mt-1 shrink-0 text-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Notas</div>
          <h2 className="truncate text-[17px] font-semibold tracking-tight text-ink">{label}</h2>
          <div className="truncate text-[11px] text-ink-3">
            {name && name !== label ? `${name} · ` : ''}
            <span className="font-mono">{target.key}</span>
          </div>
          {hasSymbolPage(target.key) && !onPage && (
            <Link to={symbolPath(target.key)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline">
              Ver análisis <ArrowUpRight size={12} />
            </Link>
          )}
        </div>
        <button onClick={close} className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label="Cerrar notas">
          <X size={16} />
        </button>
      </header>

      <div className="scroll-thin flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <Composer symbolKey={target.key} />
        <Warnings items={q.data?.warnings ?? []} />
        {q.error ? (
          <ErrorState error={q.error} />
        ) : q.isLoading ? (
          <Skeleton className="h-[120px]" />
        ) : q.notes.length === 0 ? (
          <p className="text-xs text-ink-3">Aún no hay notas sobre {label}. Las que escribas se verán en cualquier vista donde aparezca.</p>
        ) : (
          <ol className="space-y-2.5">
            {q.notes.map((n) => (
              <NoteItem key={n.id} note={n} />
            ))}
          </ol>
        )}
      </div>
    </>
  )
}

function Composer({ symbolKey }: { symbolKey: string }) {
  const [text, setText] = useState('')
  const add = useAddNote()
  const save = () => {
    if (!text.trim() || add.isPending) return
    add.mutate({ key: symbolKey, text }, { onSuccess: () => setText('') })
  }
  return (
    <div className="space-y-2">
      <textarea
        autoFocus
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={keys(save)}
        placeholder="Escribe una nota sobre este símbolo…"
        aria-label="Nueva nota"
        className={textareaCls}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-ink-3">Ctrl + Enter para guardar</span>
        <button onClick={save} disabled={!text.trim() || add.isPending} className={primaryBtn}>
          {add.isPending ? 'Guardando…' : 'Guardar nota'}
        </button>
      </div>
      {add.error && <p className="text-xs text-down">{errorText(add.error)}</p>}
    </div>
  )
}

export function NoteItem({ note }: { note: Note }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note.text)
  const [confirm, setConfirm] = useState(false)
  const update = useUpdateNote()
  const remove = useDeleteNote()
  const edited = note.updated_at !== note.created_at

  const save = () => {
    if (!draft.trim() || update.isPending) return
    if (draft.trim() === note.text) return setEditing(false)
    update.mutate({ id: note.id, text: draft }, { onSuccess: () => setEditing(false) })
  }
  const cancel = () => {
    setDraft(note.text)
    setEditing(false)
    update.reset()
  }

  return (
    <li className="rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
      {editing ? (
        <div className="space-y-2">
          <textarea
            autoFocus
            rows={Math.min(12, Math.max(3, draft.split('\n').length + 1))}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={keys(save, cancel)}
            aria-label="Editar nota"
            className={textareaCls}
          />
          <div className="flex justify-end gap-1.5">
            <button onClick={cancel} className={quietBtn}>
              Cancelar
            </button>
            <button onClick={save} disabled={!draft.trim() || update.isPending} className={primaryBtn}>
              {update.isPending ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
          {update.error && <p className="text-xs text-down">{errorText(update.error)}</p>}
        </div>
      ) : (
        <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">{note.text}</p>
      )}
      <div className="mt-2 flex items-center gap-2 text-[11px] text-ink-3">
        <span className="flex-1" title={edited ? `Creada ${fmtFullDateTime(note.created_at)}` : undefined}>
          {fmtFullDateTime(note.created_at)}
          {edited && ` · editada ${fmtFullDateTime(note.updated_at)}`}
        </span>
        {!editing &&
          (confirm ? (
            <span className="inline-flex items-center gap-1">
              <span className="text-ink-2">¿Borrar?</span>
              <button
                onClick={() => remove.mutate(note.id)}
                disabled={remove.isPending}
                className="rounded px-1.5 py-0.5 font-medium text-down hover:bg-down-soft"
              >
                Sí
              </button>
              <button onClick={() => setConfirm(false)} className="rounded px-1.5 py-0.5 hover:bg-surface-3">
                No
              </button>
            </span>
          ) : (
            <>
              <button onClick={() => setEditing(true)} className="rounded p-1 hover:bg-surface-3 hover:text-ink-2" aria-label="Editar nota" title="Editar">
                <Pencil size={13} />
              </button>
              <button onClick={() => setConfirm(true)} className="rounded p-1 hover:bg-surface-3 hover:text-down" aria-label="Borrar nota" title="Borrar">
                <Trash2 size={13} />
              </button>
            </>
          ))}
      </div>
      {remove.error && <p className="mt-1 text-xs text-down">{errorText(remove.error)}</p>}
    </li>
  )
}
