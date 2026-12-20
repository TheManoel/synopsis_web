import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { ArrowRight, ChartNoAxesCombined, ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { post, useStrategyLabCatalog } from '../lib/api'
import { DASH, fmtDate, fmtLevel, fmtNum, fmtPct, fmtSigned } from '../lib/format'
import { QUADRANTS, QUADRANT_LABEL } from '../lib/rotation'
import type { Quadrant, RotationBoard, RotationGroup, TurnBucket, TurnCondition, TurnEpisode, TurnRequest, TurnResult, TurnStats } from '../lib/types'
import type { SeriesSpec } from './charts/TimeChart'
import { EventDetail, NumberField, StudyDialog } from './QuickStudy'
import { Delta, ErrorState, Pill, Segmented, Skeleton, Warnings } from './ui'

const field = 'rounded-lg border border-line-strong bg-surface-2 px-2 py-1.5 text-xs text-ink max-w-full'
const titles: Record<TurnCondition, string> = {
  above: 'Al menos 2 cierres seguidos sobre SMA50',
  recent: 'Segundo cierre de la racha esta semana',
  high: 'Cierre sobre el máximo previo',
  line: 'Cruce al alza de directriz bajista',
  strategy: 'Entrada de Strategy Lab',
}
const keys = Object.keys(titles) as TurnCondition[]
const buckets: Record<TurnBucket, string> = {
  selected: 'Selección', control: 'Referencia', unknown: 'Sin datos', outside: 'Fuera del contraste',
}
type Props = { board: RotationBoard; group: RotationGroup }

export function TurnStudyButton({ board, group }: Props) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-accent-soft px-2 py-1.5 text-xs font-medium text-accent hover:underline"
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <ChartNoAxesCombined size={14}/>Estudiar giro
    </button>
    {open && <StudyDialog title={'Giros semanales · ' + board.title} close={() => setOpen(false)}>
      <TurnStudy board={board} group={group}/>
    </StudyDialog>}
  </>
}

function TurnStudy({ board, group }: Props) {
  const catalog = useStrategyLabCatalog()
  const base: TurnRequest = {
    universe: board.code, symbol: group.symbol, origin: 'Improving', destination: 'Leading',
    since: null, conditions: [], isolate: null, window: 50, natural: false, width: 15, strategy: null,
  }
  const [req, set] = useState(base)
  const [period, setPeriod] = useState('3M')
  const change = (patch: Partial<TurnRequest>) => set(prev => ({ ...prev, ...patch }))
  const q = useQuery({ queryKey: ['turn-study', req], staleTime: req.strategy ? 0 : 60_000,
    queryFn: () => post<TurnResult>('/event-studies/rotation', req) })
  const { data } = q
  const rows = data?.comparison.rows
  const last = rows?.find(r => r.episode.key === group.key)
  const filter = (k: TurnCondition, active: boolean, strategy = req.strategy) => {
    const conditions = keys.filter(c => c === k ? active : req.conditions.includes(c))
    change({ conditions, strategy, isolate: req.isolate && conditions.includes(req.isolate) ? req.isolate : null })
  }
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Segmented label="Ámbito del giro" size="sm" value={req.symbol ?? '*'}
        options={[{ value: group.symbol, label: group.symbol }, { value: '*', label: 'Todo el universo' }]}
        onChange={v => change({ symbol: v === '*' ? null : v })}/>
      <label>Desde <input type="date" min="2005-01-01" className={field} value={req.since ?? ''}
        onChange={e => change({ since: e.target.value || null })}/></label>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Cuadrante de origen" className={field} value={req.origin ?? ''}
        onChange={e => change({ origin: e.target.value as Quadrant || null })}>
        <option value="">Cualquier otro</option>
        {QUADRANTS.map(c => <option key={c} value={c} disabled={c === req.destination}>{QUADRANT_LABEL[c]}</option>)}
      </select>
      <ArrowRight size={14} className="text-ink-3"/>
      <select aria-label="Cuadrante de destino" className={field} value={req.destination}
        onChange={e => change({ destination: e.target.value as Quadrant, origin: e.target.value === req.origin ? null : req.origin })}>
        {QUADRANTS.map(c => <option key={c} value={c}>{QUADRANT_LABEL[c]}</option>)}
      </select>
      <span className="ml-auto text-ink-2">Semanas cerradas · desde 2005</span>
    </div>
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2">
        <strong className="font-medium">Giros de partida · {data?.instruments ?? DASH} ETF</strong>
        <span className="num text-sm font-semibold">{rows?.length ?? DASH}</span>
      </div>
      <div className="mt-3 flex justify-between gap-2 text-[11px] text-ink-2">
        <span>{last ? 'Último giro de ' + group.symbol + ' · ' + fmtDate(last.episode.event.day) + ' · cierre ' + fmtLevel(last.episode.technicals.close)
          : group.symbol + (data ? ' · sin giros en el periodo' : '')}</span>
        <span className="shrink-0">Casos restantes</span>
      </div>
      {keys.map(k => {
        const step = data?.comparison.steps.find(s => s.condition === k)
        const active = req.conditions.includes(k)
        const t = last?.episode.technicals
        const flag = last?.episode.flags[k]
        const hint = t && ({
          above: t.streak == null ? null : t.streak + ' cierres · SMA50 ' + fmtLevel(t.sma),
          recent: t.second ? fmtDate(t.second) : null,
          high: t.high && fmtLevel(t.high.value) + ' · ' + fmtDate(t.high.observed),
          line: t.projected == null ? null : (t.descending ? fmtLevel(t.projected) : 'Recta no bajista') + ' · ' + t.anchors.map(a => fmtDate(a.observed)).join(' → '),
          strategy: data?.entry_text,
        })[k]
        return <div key={k} className="flex items-center justify-between gap-2 border-b border-line py-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {k !== 'strategy' ? <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4 shrink-0 accent-accent" checked={active} onChange={() => filter(k, !active)}/>
                {titles[k]}
              </label> : <select className={field} aria-label={titles.strategy} value={req.strategy ?? ''}
                onChange={e => filter(k, !!e.target.value, e.target.value || null)}>
                <option value="">Sin regla de Strategy Lab</option>
                {catalog.data?.strategies.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>}
              {k === 'high' && <>
                <NumberField label="Ventana del máximo" value={req.window} min={2} max={504} step="1" onCommit={n => change({ window: n! })}/>
                <select className={field} aria-label="Unidad del máximo" value={req.natural ? 'days' : 'sessions'}
                  onChange={e => change({ natural: e.target.value === 'days' })}>
                  <option value="sessions">sesiones</option><option value="days">días naturales</option>
                </select>
              </>}
              {k === 'line' && <>
                <NumberField label="Sesiones a cada lado del pivote" min={1} max={60} step="1" value={req.width} onCommit={n => change({ width: n! })}/>
                <span className="text-ink-2">a cada lado</span>
              </>}
            </div>
            {(hint || flag !== undefined) && <div className="mt-1 pl-6 text-[11px] text-ink-2">
              <span className={clsx('font-medium', flag && 'text-up')}>{flag == null ? 'Sin datos' : flag ? 'Sí' : 'No'}</span>
              {hint && ' · ' + hint}
            </div>}
          </div>
          <div className="num text-right">
            {active && <strong className="text-sm font-semibold text-accent">{step?.matches ?? DASH}</strong>}
            {!!step?.unknown && <div className="text-[10px] text-warn">{step.unknown} sin dato</div>}
          </div>
        </div>
      })}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        {group.symbol === 'XTL' && <button className="text-accent hover:underline" onClick={() => set({ ...base, symbol: null, natural: true,
          conditions: ['above', 'recent', 'high', 'line'], isolate: 'line' })}>Probar ejemplo XTL</button>}
        <button className="text-ink-2 hover:underline" onClick={() => change({ conditions: [], strategy: null, isolate: null })}>Quitar condiciones</button>
      </div>
      <details className="mt-2 text-[11px] leading-relaxed text-ink-2">
        <summary className="cursor-pointer">Cómo se evalúan las condiciones</summary>
        El cierre del giro debe cumplir todas las marcadas. La racha sigue vigente y su segundo cierre debe ser posterior al cierre semanal anterior si eliges recuperación reciente.
        El máximo excluye la sesión del giro. La recta superior lineal de 252 sesiones usa máximos confirmados al cierre anterior.
        Comparamos ambos cierres con esa misma recta. La entrada de Strategy Lab usa la regla diaria con sus valores guardados o por defecto.
        Cada retorno mide el ETF del giro, también para reglas de venta en corto.
      </details>
      {catalog.error && <ErrorState error={catalog.error}/>}
    </section>
    <SavedTurns req={req} period={period} symbol={group.symbol} restore={({ definition, period }) => {
      set({ ...definition, symbol: definition.symbol ? group.symbol : null })
      setPeriod(period)
    }}/>
    {req.conditions.length > 1 && <label className="flex flex-wrap items-center gap-2">Comparar con
      <select aria-label="Referencia del giro" className={field} value={req.isolate ?? ''}
        onChange={e => change({ isolate: e.target.value as TurnCondition || null })}>
        <option value="">Todos los demás giros evaluables</option>
        {req.conditions.map(k => <option key={k} value={k}>Falla solo · {titles[k]}</option>)}
      </select>
    </label>}
    {q.error ? <ErrorState error={q.error}/> : !data ? <Skeleton className="h-52"/> :
      <Contrast key={JSON.stringify(req)} data={data} period={period} setPeriod={setPeriod} filtered={!!req.conditions.length}/>}
  </>
}

function Contrast({ data, period, setPeriod, filtered }: {
  data: TurnResult; period: string; setPeriod: (period: string) => void; filtered: boolean
}) {
  const { horizons, rows } = data.comparison
  const { selected, control, sessions } = horizons.find(h => h.period === period)!
  const [bucket, pick] = useState<TurnBucket>(rows.some(r => r.bucket === 'selected') ? 'selected' : rows[0]?.bucket ?? 'selected')
  const [expanded, expand] = useState('')
  const [limit, show] = useState(30)
  const items = rows.filter(r => r.bucket === bucket)
  const stats: [string, (s: TurnStats) => string][] = [
    ['Giros completos / total', s => s.count + ' / ' + s.total],
    ['Bloques temporales', s => String(s.blocks)],
    ['Mediana', s => fmtPct(s.median)], ['Media', s => fmtPct(s.mean)],
    ['Positivos', s => s.positive == null ? DASH : fmtNum(s.positive, 1) + '%'],
    ['Mínimo · mediana', s => fmtPct(s.mae)], ['Máximo · mediana', s => fmtPct(s.mfe)],
    ['Respeta el mínimo previo', s => s.held_pct == null ? DASH : fmtNum(s.held_pct, 1) + '% (' + s.floor_count + ')'],
  ]
  return <>
    <Warnings items={data.warnings}/>
    <section aria-live="polite">
      {!rows.length && <p className="mb-2 text-warn">No se han encontrado giros para este periodo y estos cuadrantes.</p>}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <strong className="font-medium">Evolución del propio ETF</strong>
        <Segmented size="sm" label="Horizonte" value={period} onChange={setPeriod}
          options={horizons.map(h => ({ value: h.period, label: h.period }))}/>
      </div>
      <table className="w-full text-right">
        <thead className="text-[11px] text-ink-2"><tr>
          <th className="text-left">{sessions} sesiones</th><th>Selección</th>{filtered && <th>Referencia</th>}
        </tr></thead>
        <tbody>{stats.map(([name, render]) => <tr key={name} className={clsx('border-b border-line', name === 'Mediana' && 'bg-accent-soft font-semibold')}>
          <td className="py-1.5 text-left">{name}</td><td className="num">{render(selected)}</td>
          {filtered && <td className="num">{render(control)}</td>}
        </tr>)}</tbody>
      </table>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {selected.median != null && control.median != null && <span>Diferencia de medianas <strong className="num">{fmtSigned(selected.median - control.median, 2, ' pp')}</strong></span>}
        {!selected.total ? <Pill tone="warn">Sin coincidencias</Pill> : !selected.count ? <Pill tone="warn">Sin resultados completos</Pill> :
          (selected.blocks < 5 || (filtered && control.blocks < 5)) && <Pill tone="warn">Menos de 5 bloques en alguna muestra</Pill>}
        {filtered && !control.total && <span className="text-ink-2">Sin giros de referencia.</span>}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-2">Desde la apertura siguiente hasta el cierre a {sessions} sesiones, sin costes.
        Los extremos usan mínimos y máximos intradía. El mínimo previo usa la misma ventana que el máximo de la condición.
        Se indica entre paréntesis cuántos casos permiten comprobarlo. Cada ETF cuenta una vez por giro. Las ventanas que se solapan forman un bloque, incluso entre ETF.</p>
    </section>
    <section>
      <div className="mb-2 flex flex-wrap gap-2">
        {(Object.keys(buckets) as TurnBucket[]).map(b => {
          const n = rows.filter(r => r.bucket === b).length
          return !!n && <button key={b} aria-pressed={b === bucket} className={clsx('rounded-md px-2 py-1.5', b === bucket ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-surface-2')}
            onClick={() => { pick(b); show(30); expand('') }}>{buckets[b]} · {n}</button>
        })}
      </div>
      {items.slice(0, limit).map(({ episode: e }) => {
        const id = e.key + e.event.day
        const v = e.outcome.values[period]
        return <div key={id} className="border-t border-line">
          <button type="button" aria-expanded={expanded === id} onClick={() => expand(expanded === id ? '' : id)}
            className="flex w-full items-center gap-2 py-2.5 text-left hover:bg-surface-2">
            <ChevronDown size={14} className={expanded === id ? 'rotate-180' : ''}/>
            <strong className="w-16">{e.key.split('@')[0]}</strong>
            <span className="flex-1">{fmtDate(e.event.day)}</span>
            {e.outcome.missing || e.outcome.unavailable.includes(period) ? 'Sin datos' : v == null ? 'Pendiente' : <Delta value={v} text={fmtPct(v)}/>}
          </button>
          {expanded === id && <TurnDetail episode={e} period={period}/>}
        </div>
      })}
      {items.length > limit && <button className="py-2 text-accent" onClick={() => show(limit + 30)}>Ver más giros</button>}
    </section>
    <p className="text-[11px] text-ink-3">{fmtDate(data.start)} – {fmtDate(data.end)} · Estudio exploratorio con el universo actual · Motor {data.engine_version}</p>
  </>
}

function TurnDetail({ episode: e, period }: { episode: TurnEpisode; period: string }) {
  const t = e.technicals
  const guides = useMemo<SeriesSpec[]>(() => {
    const series: SeriesSpec[] = []
    if (t.high) series.push({ type: 'line', id: 'high', label: 'Máximo previo', color: 'var(--s3)', dashed: true,
      data: [t.high.observed, e.event.day].map(time => ({ time, value: t.high!.value })) })
    if (t.projected != null && t.descending) series.push({ type: 'line', id: 'line', label: 'Directriz', color: 'var(--s2)', dashed: true,
      data: [...t.anchors.map(a => ({ time: a.observed, value: a.value })), { time: e.event.day, value: t.projected }] })
    return series
  }, [e.event.day, t])
  const start = [e.outcome.chart_start, t.high?.observed, t.anchors[0]?.observed].filter((d): d is string => !!d).sort()[0]
  const row = start && e.outcome.chart_end && Date.parse(e.outcome.chart_end) - Date.parse(start) <= 730 * 86400000
    ? { ...e.outcome, chart_start: start } : e.outcome
  return <div className="space-y-2">
    <div className="rounded-lg bg-surface-2 p-3 leading-relaxed text-ink-2">
      <div>Cierre {fmtLevel(t.close)} · SMA50 {fmtLevel(t.sma)} · Racha {t.streak ?? DASH} · Segundo cierre {fmtDate(t.second)}</div>
      <div>Máximo {fmtLevel(t.high?.value)} del {fmtDate(t.high?.observed)} · Recta {fmtLevel(t.projected)} {t.descending === false && '(no bajista)'}</div>
      {t.anchors.map(a => <div key={a.observed}>Ancla {fmtDate(a.observed)} · {fmtLevel(a.value)} · confirmada {fmtDate(a.available)}</div>)}
      {t.descending && <div>Cierre previo {fmtLevel(t.prior_close)} · Recta previa {fmtLevel(t.prior_level)}</div>}
      <div className="my-1">{keys.filter(k => k in e.flags).map(k => <div key={k}>
        {titles[k]} · <strong>{e.flags[k] == null ? DASH : e.flags[k] ? 'Sí' : 'No'}</strong>
      </div>)}</div>
      <div>Mínimo previo {fmtLevel(t.floor?.value)} del {fmtDate(t.floor?.observed)}
        {e.held[period] != null && (e.held[period] ? ' · respetado' : ' · perforado')}</div>
      <div>Extremos a {period} · {fmtPct(e.mae[period])} / {fmtPct(e.mfe[period])}</div>
    </div>
    <EventDetail event={e.event} row={row} target={e.key} period={period} rotation guides={guides}/>
  </div>
}

type SavedTurn = { name: string; definition: TurnRequest; period: string }

function SavedTurns({ req, period, symbol, restore }: {
  req: TurnRequest; period: string; symbol: string; restore: (item: SavedTurn) => void
}) {
  const storageKey = 'synopsis.turns.v1.' + req.universe
  const [name, rename] = useState('')
  const [failed, fail] = useState(false)
  const [items, update] = useState<SavedTurn[]>(() => {
    try {
      const loaded = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
      return Array.isArray(loaded) ? loaded.filter(s => s?.definition?.universe === req.universe &&
        Array.isArray(s.definition.conditions) && ['1W', '1M', '3M', '6M'].includes(s.period) && typeof s.name === 'string') : []
    } catch { return [] }
  })
  const save = (next: SavedTurn[]) => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      update(next)
      rename('')
      fail(false)
    } catch { fail(true) }
  }
  const repeated = items.some(i => i.name === name.trim())
  return <details className="text-[11px] text-ink-2">
    <summary className="cursor-pointer">Guardar o recuperar condiciones · {items.length}</summary>
    <p className="my-2">Guardado en este navegador para el universo actual. Al abrir se recalcula con los datos y la estrategia vigentes.
      Las definiciones de un solo ETF se aplican al grupo elegido ({symbol}).</p>
    <form className="mb-1 flex gap-2" onSubmit={e => {
      e.preventDefault()
      if (name.trim() && !repeated) save([...items, { name: name.trim(), definition: req, period }])
    }}>
      <input value={name} onChange={e => rename(e.target.value)} aria-label="Nombre del estudio" maxLength={70} placeholder="Nombre del estudio" className={clsx(field, 'min-w-0 flex-1')}/>
      <button type="submit" className="rounded-lg bg-accent-soft px-3 text-accent disabled:opacity-50" disabled={!name.trim() || repeated}>Guardar</button>
    </form>
    {repeated && <span>Ya existe ese nombre.</span>}
    {failed && <span role="alert">No se pudo escribir en el almacenamiento local.</span>}
    {items.map(i => <div key={i.name} className="flex items-center justify-between gap-2 border-b border-line py-1.5">
      <button className="min-w-0 break-words text-left text-accent hover:underline" onClick={() => restore(i)}>
        {i.name} · {i.definition.symbol ? symbol : 'Universo'} · {i.period}
      </button>
      <button className="shrink-0 hover:underline" onClick={() => {
        if (window.confirm('¿Eliminar el estudio «' + i.name + '» de este navegador?')) save(items.filter(x => x !== i))
      }}>Eliminar</button>
    </div>)}
  </details>
}
