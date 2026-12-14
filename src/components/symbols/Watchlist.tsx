import clsx from 'clsx'
import { AlertTriangle, ChevronRight, GripVertical, Star, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useSaveWatchlist, useWatchlist } from '../../lib/api'
import { fmtChange, fmtLevel } from '../../lib/format'
import type { WatchItem, WatchNode } from '../../lib/types'
import { Sparkline } from '../charts/Sparkline'
import { Delta, ErrorState, Skeleton, Warnings } from '../ui'
import { symbolPath } from '../../lib/symbolNav'
import { NoteMark } from '../notes/NoteButton'
import { AlertMark } from '../alerts/AlertMark'

function Row({
  item,
  active,
  onRemove,
  drag,
}: {
  item: WatchItem
  active: boolean
  onRemove: () => void
  drag: { onDragStart: () => void; onDragOver: (e: React.DragEvent) => void; onDrop: () => void; over: 'before' | 'after' | null }
}) {
  return (
    <li
      draggable
      onDragStart={drag.onDragStart}
      onDragOver={drag.onDragOver}
      onDrop={drag.onDrop}
      className={clsx(
        'group relative',
        drag.over === 'before' && 'before:absolute before:inset-x-2 before:-top-px before:h-0.5 before:rounded before:bg-accent',
        drag.over === 'after' && 'after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded after:bg-accent',
      )}
    >
      <Link
        to={symbolPath(item.key)}
        aria-current={active ? 'page' : undefined}
        className={clsx(
          'flex items-center gap-2 rounded-lg py-2 pl-1 pr-2 transition-colors',
          active ? 'bg-accent-soft' : 'hover:bg-surface-2',
        )}
      >
        <GripVertical size={13} className="shrink-0 cursor-grab text-ink-3 opacity-0 group-hover:opacity-100" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate text-[13px] font-semibold text-ink">{item.ticker}</span>
            <NoteMark symbolKey={item.key} label={item.ticker} />
            {!item.key.startsWith('ratio:') && !item.key.startsWith('spread:') && (
              <AlertMark symbolKey={item.key} label={item.ticker} />
            )}
            {item.warnings.length > 0 && (
              <span title={item.warnings.join(' · ')}>
                <AlertTriangle size={11} className="text-warn" aria-label={item.warnings.join(' · ')} />
              </span>
            )}
          </div>
          <div className="truncate text-[11px] text-ink-3">{item.name ?? ''}</div>
        </div>
        <Sparkline values={item.spark} width={46} height={22} />
        <div className="w-[64px] shrink-0 text-right">
          <div className="num text-[12px] text-ink">{fmtLevel(item.last, item.kind)}</div>
          <Delta
            value={item.change_1d}
            text={fmtChange({ horizon: '1D', value: item.change_1d, pct: null }, item.kind)}
            className="justify-end text-[11px]"
          />
        </div>
      </Link>
      <button
        onClick={onRemove}
        className="absolute -right-1 top-1 hidden rounded-full bg-surface-3 p-0.5 text-ink-3 hover:text-down group-hover:block"
        aria-label={`Quitar ${item.ticker} de la watchlist`}
        title="Quitar de la watchlist"
      >
        <X size={11} />
      </button>
    </li>
  )
}

const FOLDED_KEY = 'synopsis.watchlist.folded'

/** The ids of the folded nodes, remembered in this browser. */
function useFolded(): [Set<string>, (ids: Set<string>) => void] {
  const [folded, setFolded] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(FOLDED_KEY)
      return new Set(raw ? (JSON.parse(raw) as string[]) : [])
    } catch {
      return new Set()
    }
  })
  const set = (ids: Set<string>) => {
    setFolded(ids)
    try {
      localStorage.setItem(FOLDED_KEY, JSON.stringify([...ids]))
    } catch {
      /* no storage */
    }
  }
  return [folded, set]
}

function allIds(nodes: WatchNode[]): string[] {
  return nodes.flatMap((n) => [n.id, ...allIds(n.children)])
}

function holds(node: WatchNode, key: string | null): boolean {
  return key != null && (node.keys.includes(key) || node.children.some((c) => holds(c, key)))
}

const HEADER: Record<number, string> = {
  0: 'border-b border-line pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-2',
  1: 'pt-1 text-[11px] font-medium text-ink-2',
  2: 'text-[10.5px] text-ink-3',
}

export function WatchlistPanel({ activeKey }: { activeKey: string | null }) {
  const { data, isLoading, error } = useWatchlist()
  const save = useSaveWatchlist()
  const [folded, setFolded] = useFolded()
  // Drag state by key: a row only moves inside its own bucket (region, group
  // and subgroup come from the asset, not from where it sits in the list).
  const [dragFrom, setDragFrom] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const items = data?.items ?? []
  const regions = data?.regions ?? []
  const keys = items.map((i) => i.key)
  const byKey = new Map(items.map((i) => [i.key, i]))
  const bucketOf = (key: string) => {
    const it = byKey.get(key)
    return it ? [it.region, it.group, it.subgroup ?? ''].join('\u0000') : null
  }
  const ids = allIds(regions)
  const anyOpen = ids.some((id) => !folded.has(id))

  const toggle = (id: string) => {
    const next = new Set(folded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setFolded(next)
  }

  const move = (fromKey: string, toKey: string) => {
    if (fromKey === toKey) return
    const next = [...keys]
    const from = next.indexOf(fromKey)
    const to = next.indexOf(toKey)
    if (from < 0 || to < 0) return
    next.splice(from, 1)
    next.splice(to, 0, fromKey) // takes the target's place: after it going down, before it going up
    save.mutate(next)
  }

  const endDrag = () => {
    setDragFrom(null)
    setOver(null)
  }

  const row = (item: WatchItem) => {
    const same = dragFrom != null && bucketOf(dragFrom) === bucketOf(item.key)
    return (
      <Row
        key={item.key}
        item={item}
        active={item.key === activeKey}
        onRemove={() => save.mutate(keys.filter((k) => k !== item.key))}
        drag={{
          onDragStart: () => setDragFrom(item.key),
          onDragOver: (e) => {
            if (!same) return // no preventDefault: the drop is refused
            e.preventDefault()
            setOver(item.key)
          },
          onDrop: () => {
            if (dragFrom != null && same) move(dragFrom, item.key)
            endDrag()
          },
          over:
            over === item.key && same && dragFrom !== item.key
              ? keys.indexOf(dragFrom!) > keys.indexOf(item.key)
                ? 'before'
                : 'after'
              : null,
        }}
      />
    )
  }

  const node = (n: WatchNode, depth: number) => {
    const open = !folded.has(n.id)
    const marked = !open && holds(n, activeKey)
    const rows = n.keys.map((k) => byKey.get(k)).filter((it): it is WatchItem => it != null)
    return (
      <section key={n.id} aria-label={n.label} className={clsx(depth === 0 ? 'mt-3 first:mt-0' : depth === 2 && 'pl-2')}>
        <button
          type="button"
          onClick={() => toggle(n.id)}
          aria-expanded={open}
          className={clsx('flex w-full items-center gap-1 px-1 text-left hover:text-ink', HEADER[depth] ?? HEADER[2])}
          title={open ? 'Plegar' : 'Desplegar'}
        >
          <ChevronRight
            size={depth === 0 ? 12 : 11}
            className={clsx('shrink-0 text-ink-3 transition-transform', open && 'rotate-90')}
            aria-hidden
          />
          <span className={clsx('min-w-0 flex-1 truncate', marked && 'text-accent')}>{n.label}</span>
          <span className="num text-[10px] font-normal normal-case tracking-normal text-ink-3">{n.count}</span>
        </button>
        {open && (
          <div className={clsx(depth === 0 ? 'mt-1' : 'mt-0.5')}>
            {rows.length > 0 && (
              <ul className="space-y-0.5" onDragLeave={() => setOver(null)}>
                {rows.map(row)}
              </ul>
            )}
            {n.children.map((c) => node(c, depth + 1))}
          </div>
        )}
      </section>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between px-1 pb-2">
        <span className="eyebrow">Watchlist</span>
        <div className="flex items-center gap-2">
          {ids.length > 0 && (
            <button
              type="button"
              onClick={() => setFolded(anyOpen ? new Set(ids) : new Set())}
              className="text-[10px] text-ink-3 hover:text-ink"
            >
              {anyOpen ? 'Plegar todo' : 'Desplegar todo'}
            </button>
          )}
          <span className="text-[10px] text-ink-3">{items.length ? `${items.length}` : ''}</span>
        </div>
      </div>
      {isLoading && <Skeleton className="h-40" />}
      {error && <ErrorState error={error} />}
      {save.error && <ErrorState error={save.error} />}
      {data && <Warnings items={data.warnings} className="mb-2" />}
      {data && items.length === 0 && (
        <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-[11px] leading-relaxed text-ink-3">
          Sin símbolos guardados. Marca la <Star size={11} className="inline align-[-1px]" aria-hidden /> de un símbolo para
          tenerlo aquí a un clic.
        </div>
      )}
      <div onDragEnd={endDrag}>{regions.map((r) => node(r, 0))}</div>
      {items.length > 1 && <p className="px-1 pt-2 text-[10px] text-ink-3">Arrastra para reordenar dentro de un grupo.</p>}
    </div>
  )
}
