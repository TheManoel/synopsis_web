import clsx from 'clsx'
import { ArrowDownRight, ArrowUpRight, Bell, BellRing, RotateCcw, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAddAlert, useDeleteAlert, useIndicatorCatalog, useRearmAlert, useSymbolAlerts, useWatchlist } from '../../lib/api'
import { fmtDate, fmtFullDateTime, fmtLevel, fmtPct, priceDecimals } from '../../lib/format'
import { askNotifyPermission } from '../../lib/notify'
import { errorText } from '../../lib/strategyForm'
import { hasSymbolPage, symbolPath, type NotesTarget } from '../../lib/symbolNav'
import type { IndicatorDef, PriceAlert, PriceAlertCreate } from '../../lib/types'
import { ErrorState, Segmented, Skeleton, Warnings } from '../ui'

const inputCls =
  'h-8 rounded-lg border border-line bg-surface-2 px-2 text-xs text-ink outline-none transition-colors focus:border-accent disabled:opacity-50'
const btnCls = 'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50'
const primaryBtn = clsx(btnCls, 'bg-accent text-canvas hover:opacity-90')
const quietBtn = clsx(btnCls, 'text-ink-2 hover:bg-surface-2 hover:text-ink')

/** The side panel with a symbol's price alerts (`openAlerts`). Mounted once, in the shell. */
export function AlertsDrawer() {
  const [target, setTarget] = useState<NotesTarget | null>(null)
  const { pathname } = useLocation()

  useEffect(() => {
    const onOpen = (e: Event) => setTarget((e as CustomEvent<NotesTarget>).detail)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setTarget(null)
    window.addEventListener('synopsis:alerts', onOpen)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('synopsis:alerts', onOpen)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // Navigating elsewhere closes it, except to the symbol's own page.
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
        aria-label={`Alertas de ${target.label ?? target.key}`}
        className="flex h-full w-full max-w-[420px] flex-col border-l border-line bg-surface shadow-[var(--shadow)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <Panel key={target.key} target={target} onPage={pathname === symbolPath(target.key)} close={() => setTarget(null)} />
      </aside>
    </div>
  )
}

function Panel({ target, onPage, close }: { target: NotesTarget; onPage: boolean; close: () => void }) {
  const q = useSymbolAlerts(target.key)
  const label = target.label ?? q.alerts[0]?.ticker ?? target.key
  const name = q.alerts[0]?.name
  return (
    <>
      <header className="flex items-start gap-3 border-b border-line px-5 py-4">
        <Bell size={18} className="mt-1 shrink-0 text-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Alertas de precio</div>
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
        <button onClick={close} className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-2 hover:text-ink" aria-label="Cerrar alertas">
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
        ) : q.alerts.length === 0 ? (
          <p className="text-xs text-ink-3">Aún no hay alertas sobre {label}.</p>
        ) : (
          <ol className="space-y-2.5">
            {q.alerts.map((a) => (
              <AlertItem key={a.id} alert={a} />
            ))}
          </ol>
        )}
      </div>
    </>
  )
}

type Mode = 'price' | 'indicator'

function Composer({ symbolKey }: { symbolKey: string }) {
  const add = useAddAlert()
  const catalog = useIndicatorCatalog()
  const last = useWatchlist().data?.items.find((i) => i.key === symbolKey)?.last ?? null
  const defs: IndicatorDef[] = (catalog.data?.groups ?? []).flatMap((g) => g.indicators).filter((d) => d.alertable)

  const [mode, setMode] = useState<Mode>('price')
  const [price, setPrice] = useState(last != null ? last.toFixed(priceDecimals(last)) : '')
  const [defId, setDefId] = useState('sma')
  const def = defs.find((d) => d.id === defId) ?? defs[0]
  const [values, setValues] = useState<Record<string, string>>({})
  const [output, setOutput] = useState<string | null>(null)
  const [note, setNote] = useState('')

  const paramValue = (d: IndicatorDef, i: number) => values[`${d.id}.${d.params[i].key}`] ?? String(d.params[i].default)
  const spec = def ? (def.params.length ? `${def.id}:${def.params.map((_, i) => paramValue(def, i)).join(',')}` : def.id) : null
  const out = def && def.outputs.some((o) => o.key === output) ? output : (def?.outputs[0]?.key ?? null)

  const body = (): PriceAlertCreate | null => {
    const extra = note.trim() ? { note: note.trim() } : {}
    if (mode === 'price') {
      const p = Number(price.replace(',', '.'))
      return price.trim() && Number.isFinite(p) ? { key: symbolKey, price: p, ...extra } : null
    }
    return spec && out ? { key: symbolKey, spec, output: out, ...extra } : null
  }
  const ready = body() != null

  const save = () => {
    const b = body()
    if (!b || add.isPending) return
    askNotifyPermission()
    add.mutate(b, { onSuccess: () => setNote('') })
  }

  return (
    <form
      className="space-y-2.5 rounded-xl border border-line bg-surface-2/40 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-2">Nueva alerta</span>
        <Segmented<Mode>
          size="sm"
          label="Tipo de nivel"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'price', label: 'Precio' },
            { value: 'indicator', label: 'Nivel dinámico', hint: 'Una media, banda o canal: el nivel se mueve con cada barra' },
          ]}
        />
      </div>

      {mode === 'price' ? (
        <label className="flex items-center justify-between gap-3 text-xs text-ink-2">
          Precio
          <input
            autoFocus
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-label="Precio de la alerta"
            className={clsx(inputCls, 'num w-32 text-right')}
          />
        </label>
      ) : catalog.error ? (
        <ErrorState error={catalog.error} />
      ) : !def ? (
        <Skeleton className="h-16" />
      ) : (
        <div className="space-y-2">
          <label className="flex items-center justify-between gap-3 text-xs text-ink-2">
            Indicador
            <select value={def.id} onChange={(e) => setDefId(e.target.value)} className={clsx(inputCls, 'w-44')}>
              {defs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          {def.params.map((p, i) => (
            <label key={p.key} className="flex items-center justify-between gap-3 text-xs text-ink-2">
              {p.label}
              <input
                type="number"
                value={paramValue(def, i)}
                min={p.min ?? undefined}
                max={p.max ?? undefined}
                step={p.step ?? (p.kind === 'int' ? 1 : 0.1)}
                onChange={(e) => setValues((v) => ({ ...v, [`${def.id}.${p.key}`]: e.target.value }))}
                className={clsx(inputCls, 'num w-24 text-right')}
              />
            </label>
          ))}
          {def.outputs.length > 1 && (
            <label className="flex items-center justify-between gap-3 text-xs text-ink-2">
              Línea
              <select value={out ?? ''} onChange={(e) => setOutput(e.target.value)} className={clsx(inputCls, 'w-44')}>
                {def.outputs.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        placeholder="Nota (opcional): por qué este nivel"
        aria-label="Nota de la alerta"
        className={clsx(inputCls, 'w-full')}
      />
      <p className="text-[10.5px] leading-snug text-ink-3">
        El sentido lo marca el precio de ahora: si está por debajo del nivel, avisa cuando suba hasta él; si está por encima,
        cuando baje. Cuenta el máximo o el mínimo de cada barra diaria, la sesión en curso incluida.
      </p>
      <div className="flex justify-end">
        <button type="submit" disabled={!ready || add.isPending} className={primaryBtn}>
          {add.isPending ? 'Creando…' : 'Crear alerta'}
        </button>
      </div>
      {add.error && <p className="text-xs text-down">{errorText(add.error)}</p>}
    </form>
  )
}

function AlertItem({ alert: a }: { alert: PriceAlert }) {
  const [confirm, setConfirm] = useState(false)
  const rearm = useRearmAlert()
  const remove = useDeleteAlert()
  const up = a.direction === 'up'
  const Arrow = up ? ArrowUpRight : ArrowDownRight
  const fired = a.status === 'triggered'
  const dynamic = a.level_kind === 'indicator'

  return (
    <li
      className={clsx(
        'rounded-xl border px-3.5 py-3',
        fired ? 'border-warn/50 bg-warn/10' : 'border-line bg-surface-2/60',
      )}
    >
      <div className="flex items-start gap-2">
        {fired ? (
          <BellRing size={15} className="mt-0.5 shrink-0 text-warn" aria-hidden />
        ) : (
          <Arrow size={15} className={clsx('mt-0.5 shrink-0', up ? 'text-up' : 'text-down')} aria-hidden />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-ink">
            {up ? 'Sube a' : 'Baja a'} {a.level_label}
            {dynamic && a.level_now != null && <span className="num text-ink-2"> · {fmtLevel(a.level_now)}</span>}
          </div>
          <div className="text-[11px] text-ink-3">
            {fired ? (
              <span className="font-medium text-warn">
                Alcanzado el {fmtDate(a.triggered_on)}
                {a.trigger_level != null && dynamic && ` (nivel ${fmtLevel(a.trigger_level)})`}
              </span>
            ) : a.status === 'unavailable' ? (
              <span className="text-warn">Sin evaluar</span>
            ) : (
              <>
                Pendiente · precio <span className="num">{fmtLevel(a.last)}</span>
                {a.distance_pct != null && (
                  <>
                    , a <span className="num">{fmtPct(a.distance_pct, 1)}</span>
                  </>
                )}
              </>
            )}
          </div>
          {a.note && <p className="mt-1 whitespace-pre-wrap break-words text-[12px] text-ink-2">{a.note}</p>}
        </div>
      </div>
      <Warnings items={a.warnings} className="mt-2" />
      <div className="mt-2 flex items-center gap-2 text-[11px] text-ink-3">
        <span className="flex-1" title={`Precio al crearla ${fmtLevel(a.price_at_creation)} · nivel ${fmtLevel(a.level_at_creation)}`}>
          Creada {fmtFullDateTime(a.created_at)}
        </span>
        {fired && (
          <button
            onClick={() => rearm.mutate(a.id)}
            disabled={rearm.isPending}
            className={clsx(quietBtn, 'px-1.5 py-1')}
            title="Volver a armarla con el mismo nivel desde ahora"
          >
            <RotateCcw size={12} /> Rearmar
          </button>
        )}
        {confirm ? (
          <span className="inline-flex items-center gap-1">
            <span className="text-ink-2">¿Borrar?</span>
            <button onClick={() => remove.mutate(a.id)} disabled={remove.isPending} className={clsx(quietBtn, 'px-1.5 py-1 text-down')}>
              Sí
            </button>
            <button onClick={() => setConfirm(false)} className={clsx(quietBtn, 'px-1.5 py-1')}>
              No
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirm(true)} className={clsx(quietBtn, 'px-1.5 py-1')} aria-label="Borrar alerta" title="Borrar alerta">
            <Trash2 size={12} />
          </button>
        )}
      </div>
      {(rearm.error || remove.error) && <p className="mt-1 text-xs text-down">{errorText(rearm.error ?? remove.error)}</p>}
    </li>
  )
}
