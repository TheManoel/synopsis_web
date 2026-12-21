import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { Plus, X } from 'lucide-react'
import { post } from '../../lib/api'
import { DASH, fmtDate, fmtLevel, fmtNum, fmtPct } from '../../lib/format'
import { QUADRANTS, QUADRANT_COLOR } from '../../lib/rotation'
import type { Quadrant, RotationBoard, RotationGroup } from '../../lib/types'
import { ErrorState, Skeleton, Warnings } from '../ui'
import { TurnChart } from './TurnChart'
import { field, metrics, point, quadrant, type Definition, type Filter, type Result, type Views } from './types'

type Update = (patch: Partial<Definition>) => void
const action = 'inline-flex items-center gap-1 font-medium text-accent hover:underline'
const label = 'grid min-w-0 gap-1 text-[11px] text-ink-2'
const blank: Filter = { metric: 'jump', minimum: null, maximum: null, offset: 0, leg: 0 }

function Settings({ board, req: s, update }: { board: RotationBoard; req: Definition; update: Update }) {
  const { path, filters } = s
  const destination = quadrant[path[path.length - 1]]
  const change = (i: number, patch: Partial<Filter>) =>
    update({ filters: filters.map((f,j) => i === j ? { ...f, ...patch } : f) })
  const later = filters.some(f => f.offset > 0 && (f.minimum != null || f.maximum != null))
  return <section className="space-y-3 rounded-xl border border-line p-3">
    <strong className="text-sm">Circuito semanal</strong>
    <div className="grid grid-cols-2 gap-2">
      <label className={label}>ETF
        <select className={field} value={s.symbol ?? ''} onChange={e => update({ symbol: e.target.value || null })}>
          <option value="">Todo el universo</option>
          {board.groups.map(g => <option key={g.symbol}>{g.symbol}</option>)}
        </select>
      </label>
      <label className={label}>Giros desde
        <input type="date" min="2005-01-01" className={field} value={s.since} onChange={e => update({ since: e.target.value || '2005-01-01' })}/>
      </label>
    </div>
    <div className="space-y-1.5">
      {path.map((q,i) => <label key={i} className="grid grid-cols-[68px_minmax(0,1fr)] items-center gap-1">
        <span className="text-ink-2">{!i ? 'Origen' : i === path.length-1 ? '↳ Destino' : '↳ Paso ' + i}</span>
        <select aria-label={'Cuadrante ' + (i+1)} className={field} style={{ borderLeft: '3px solid ' + QUADRANT_COLOR[q] }}
          value={q} onChange={e => update({ path: path.map((p,j) => j === i ? e.target.value as Quadrant : p) })}>
          {QUADRANTS.map(v => <option key={v} value={v} disabled={v === path[i-1] || v === path[i+1]}>{quadrant[v]}</option>)}
        </select>
      </label>)}
      <div className="flex flex-wrap justify-between gap-2 py-1">
        {path.length < 8 && <button className={action} onClick={() => update({ path: [QUADRANTS[(QUADRANTS.indexOf(path[0])+3)%4], ...path] })}>
          <Plus size={14}/>Añadir paso previo
        </button>}
        {path.length > 2 && <button className={action} onClick={() => update({ path: path.slice(1), filters: filters.filter(f => f.leg < path.length-2) })}>Quitar origen</button>}
      </div>
      <p className="text-[11px] leading-relaxed text-ink-2">Cada paso puede durar varias semanas. Cualquier cuadrante intermedio que no figure en el circuito rompe la secuencia. La fecha se aplica al giro final.</p>
    </div>
    <div className="space-y-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Movimiento en el RRG</strong>
        <label className="text-ink-2">Cola <select className={field} value={s.tail_weeks} onChange={e => update({ tail_weeks: Number(e.target.value) })}>
          {Array.from({ length: 12 }, (_,i) => <option key={i} value={i+1}>{i+1} sem.</option>)}
        </select></label>
      </div>
      {filters.map((f,i) => <div key={i} className="grid gap-1.5 rounded-lg bg-surface-2 p-2">
        <div className="flex items-center gap-1">
          <select aria-label={'Métrica ' + (i+1)} className={field + ' grow'} value={f.metric}
            onChange={e => change(i, { metric: e.target.value as Filter['metric'] })}>
            {Object.entries(metrics).map(([v,name]) => <option key={v} value={v}>{name}</option>)}
          </select>
          <button aria-label={'Quitar filtro ' + (i+1)} className="p-1 text-ink-2 hover:text-ink" onClick={() => update({ filters: filters.filter((_,j) => i !== j) })}><X size={15}/></button>
        </div>
        <select aria-label={'Momento ' + (i+1)} className={field} value={f.leg ? 'leg' + f.leg : String(f.offset)}
          onChange={e => {
            const v = e.target.value
            change(i, v.startsWith('leg') ? { leg: Number(v.slice(3)), offset: 0 } : { leg: 0, offset: Number(v) })
          }}>
          <option value="0">En el giro final</option>
          {path.slice(1,-1).map((q,j) => <option key={j} value={'leg' + (path.length-j-2)}>Paso {j+1} · Entrada en {quadrant[q]}</option>)}
          {[-1,-2,-3,-4,1,2,3,4].map(v => <option key={v} value={v}>{Math.abs(v)} {Math.abs(v) === 1 ? 'semana' : 'semanas'} {v > 0 ? 'después' : 'antes'}</option>)}
        </select>
        <div className="grid grid-cols-2 gap-2">
          {(['minimum','maximum'] as const).map(k => <label key={k} className={label}>{k === 'minimum' ? 'Mínimo' : 'Máximo'}
            <input type="number" step="any" className={field} value={f[k] ?? ''} placeholder="Sin límite"
              onChange={e => change(i, { [k]: e.target.value === '' ? null : e.target.valueAsNumber })}/>
          </label>)}
        </div>
      </div>)}
      {filters.length < 16 && <button className={action} onClick={() => update({ filters: [...filters, blank] })}><Plus size={14}/>Añadir filtro de movimiento</button>}
      <p className="text-[11px] leading-relaxed text-ink-2">El salto mide la distancia al punto anterior. La cola suma los saltos de {s.tail_weeks} {s.tail_weeks === 1 ? 'semana' : 'semanas'}. El centro es (100, 100). Δ indica el cambio con signo. Todos los límites se incluyen y se aplican juntos.</p>
    </div>
    <label className={label}>Medir rentabilidad hasta
      <select className={field} value={s.sessions ?? 'exit'} onChange={e => update({ sessions: e.target.value === 'exit' ? null : Number(e.target.value) })}>
        {[5,21,63,126].map(n => <option key={n} value={n}>Cierre a {n} sesiones</option>)}
        <option value="exit">Apertura tras salir de {destination}</option>
      </select>
    </label>
    <p className="text-[11px] leading-relaxed text-ink-2">{later
      ? 'El ETF debe seguir en ' + destination + ' hasta la última semana exigida. Se entra en la apertura posterior a esa confirmación.'
      : 'Se entra en la primera apertura tras el giro final.'}</p>
  </section>
}

function EpisodePanel({ req, result, update, views, setViews }: {
  req: Definition; result: Result; update: Update; views: Views; setViews: (views: Views) => void
}) {
  const d = result.detail!
  const { event, decision, entry, finish, value, unavailable } = d.episode
  const date = (i: number | null) => point(d, i) ? fmtDate(point(d, i)?.day) : unavailable ? 'Sin datos' : 'Pendiente'
  const final = point(d, finish)
  const item = (name: string, i: number | null, color: string, price?: number | null, opening = false) =>
    <div style={{ borderColor: color }} className="border-t-2 pt-1.5">
      <div style={{ color }}>{name}</div>
      <div className="my-1 font-semibold">{date(i)}</div>
      {point(d, i) && <span className="text-[11px] text-ink-2">{opening ? 'Apertura' : 'Cierre'}{price != null && ' · ' + fmtLevel(price)}</span>}
    </div>
  const current = point(d, event)!.day
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>Detalle del episodio</strong>
      <select aria-label="Episodio" value={d.symbol + '/' + current} className={field} onChange={e => {
        const [focus_symbol, focus_day] = e.target.value.split('/')
        update({ focus_day, focus_symbol })
      }}>
        {result.rows.map(r => <option key={r.symbol + r.day} value={r.symbol + '/' + r.day}>
          {r.symbol} · {fmtDate(r.day)} · Salto {fmtNum(r.movement.jump)} · {r.unavailable ? 'Sin precios' : r.value != null ? fmtPct(r.value) : 'Pendiente'}
        </option>)}
      </select>
    </div>
    <div className="flex flex-wrap gap-2">
      {d.episode.circuit.map((day,i) => <span key={day} className="font-medium" style={{ color: QUADRANT_COLOR[req.path[i]] }}>
        {i > 0 && '→ '}{quadrant[req.path[i]]} · {fmtDate(day)}
      </span>)}
    </div>
    <div className={clsx('grid grid-cols-2 gap-2', decision === event ? 'sm:grid-cols-3' : 'sm:grid-cols-4')}>
      {item(decision === event ? 'G · Giro y decisión' : 'G · Giro',event,'var(--s1)')}
      {decision !== event && item('D · Decisión',decision,'var(--warn)')}
      {item('E · Entrada',entry,'var(--up)',point(d,entry)?.open,true)}
      {item('F · Fin',finish,'var(--ink)',req.sessions == null ? final?.open : final?.close,req.sessions == null)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong className="text-sm">{d.symbol} · {unavailable ? 'Sin datos' : value != null ? fmtPct(value) : 'Medición pendiente'}</strong>
      <div className="flex flex-wrap gap-2">
        {([['benchmark', 'Comparar con ' + d.benchmark.label], ['rotation', 'Ver RRG del episodio']] as const).map(([key, text]) =>
          <label key={key} className={clsx('inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 font-medium',
            views[key] ? 'border-accent/40 bg-accent-soft text-accent' : 'border-line-strong hover:bg-surface-2')}>
            <input type="checkbox" className="size-4 accent-accent" checked={views[key]}
              onChange={e => setViews({ ...views, [key]: e.target.checked })}/>{text}
          </label>)}
      </div>
    </div>
    {views.benchmark && !d.benchmark.base && <Warnings items={['Sin cierre común con ' + d.benchmark.label + ' hasta el evento. Se muestran los precios del ETF.']}/>}
    <TurnChart key={d.symbol + current + decision + '/' + req.tail_weeks} req={req} detail={d} views={views}/>
  </div>
}

function Summary({ data }: { data: Result }) {
  const c = data.counts
  const med = data.movement_medians
  const stat = (title: string, value: string) => <div><span className="text-[11px] text-ink-2">{title}</span><div className="num text-base font-semibold">{value}</div></div>
  return <section className="space-y-2 rounded-xl bg-surface-2 p-3">
    <div className="flex flex-wrap justify-between gap-2">
      {stat('Giros seleccionados',data.selected + ' / ' + c.total)}{stat('Medidos',String(data.complete))}
      {stat('Mediana',fmtPct(data.median))}{stat('Media',fmtPct(data.mean))}{stat('Positivos',data.positive == null ? DASH : fmtNum(data.positive,1)+'%')}
    </div>
    {data.selected > 0 && <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2 num">
      <strong>Medianas en el giro final</strong>
      <span>Salto {fmtNum(med.jump,3)}</span><span>Distancia al centro {fmtNum(med.distance,3)}</span>
      <span>Cola {fmtNum(med.tail,3)}</span><span>Ratio {fmtNum(med.ratio,3)}</span><span>Momentum {fmtNum(med.momentum,3)}</span>
    </div>}
    <div className="text-[11px] text-ink-2">{c.excluded} descartados · {c.missing} sin datos RRG · {c.waiting} por confirmar · {c.pending} pendientes de medición · {c.unavailable} sin precios o continuidad</div>
  </section>
}

export function TimedStudy({ board, group }: { board: RotationBoard; group: RotationGroup }) {
  const base: Definition = {
    universe: board.code, symbol: group.symbol, since: '2005-01-01', path: ['Improving','Leading'],
    tail_weeks: 4, filters: [], sessions: 21, focus_symbol: null, focus_day: null,
  }
  const [s, set] = useState(base)
  const [views, setViews] = useState<Views>({ benchmark: false, rotation: true })
  const req = { ...s, filters: s.filters.filter(f => f.minimum != null || f.maximum != null) }
  const invalid = req.filters.some(f => f.minimum != null && f.maximum != null && f.minimum > f.maximum)
  const { data, error } = useQuery({ queryKey: ['rrg-circuits',req], enabled: !invalid, staleTime: 60_000,
    queryFn: () => post<Result>('/event-studies/rotation/timeline',req) })
  const update: Update = patch => {
    const focus = data?.detail
    const next = { ...s, ...patch }
    if (patch.symbol !== undefined || patch.path) {
      next.focus_day = next.focus_symbol = null
    } else if (focus && patch.focus_day === undefined) {
      next.focus_day = point(focus, focus.episode.event)!.day
      next.focus_symbol = focus.symbol
    }
    set(next)
  }
  return <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[304px_minmax(0,1fr)]">
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        {board.code === 'eu_sectors' && <button className={action} onClick={() => set({ ...base,
          symbol: 'STK', path: ['Lagging','Improving','Leading'], focus_symbol: 'STK', focus_day: '2025-09-19',
          filters: [{ ...blank, minimum: 1.5 }, { ...blank, offset: 1, minimum: .8 }],
        })}>Ejemplo STK · Sep 2025</button>}
        <button className={action} onClick={() => set(base)}>Restablecer</button>
      </div>
      <Settings req={s} board={board} update={update}/>
    </div>
    <div className="min-w-0 space-y-3">
      {invalid ? <Warnings items={['El mínimo supera el máximo. Revisa los límites.']}/> : error ? <ErrorState error={error}/> : !data ?
        <Skeleton className="h-96"/> : <>
          <Warnings items={data.warnings}/>
          <Summary data={data}/>
          {data.detail ? <EpisodePanel result={data} req={req} update={update} views={views} setViews={setViews}/> : <p>Sin episodios para este circuito y estos límites.</p>}
          <div className="text-[11px] text-ink-2">Hasta {fmtDate(data.end)} · Precios del ETF en su moneda · Sin costes · RRG frente a sus pares</div>
        </>}
    </div>
  </div>
}
