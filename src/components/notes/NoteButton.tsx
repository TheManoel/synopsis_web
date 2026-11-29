import clsx from 'clsx'
import { StickyNote } from 'lucide-react'
import type { MouseEvent } from 'react'
import { useSymbolNotes } from '../../lib/api'
import { openNotes } from '../../lib/symbolNav'

const title = (label: string, n: number) =>
  n ? `${n} ${n === 1 ? 'nota' : 'notas'} sobre ${label}: ver o añadir` : `Añadir una nota sobre ${label}`

/** Opens the symbol's notes; shows how many there are. For headers and detail panels. */
export function NotesButton({ symbolKey, label, className }: { symbolKey: string; label: string; className?: string }) {
  const { notes } = useSymbolNotes(symbolKey)
  const n = notes.length
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        openNotes({ key: symbolKey, label })
      }}
      title={title(label, n)}
      className={clsx(
        'inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-medium hover:bg-surface-2',
        n ? 'text-accent' : 'text-ink-3 hover:text-ink-2',
        className,
      )}
    >
      <StickyNote size={16} aria-hidden />
      <span className={clsx(!n && 'sr-only')}>{n ? `${n} ${n === 1 ? 'nota' : 'notas'}` : 'Notas'}</span>
    </button>
  )
}

/** Compact mark for a row: always visible when the symbol has notes; otherwise it
 *  appears when the row (a `group`) is hovered or the mark focused. */
export function NoteMark({ symbolKey, label, className }: { symbolKey: string; label: string; className?: string }) {
  const { notes } = useSymbolNotes(symbolKey)
  const n = notes.length
  const open = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    openNotes({ key: symbolKey, label })
  }
  return (
    <button
      type="button"
      onClick={open}
      title={title(label, n)}
      className={clsx(
        'inline-flex shrink-0 items-center gap-0.5 rounded px-0.5 text-[10px] font-semibold leading-none',
        n ? 'text-accent hover:bg-accent-soft' : 'text-ink-3 opacity-0 hover:text-ink-2 focus-visible:opacity-100 group-hover:opacity-100',
        className,
      )}
    >
      <StickyNote size={12} aria-hidden />
      {n > 0 ? <span className="num">{n}</span> : <span className="sr-only">Añadir nota</span>}
    </button>
  )
}
