import { useQuery } from '@tanstack/react-query'
import clsx from 'clsx'
import { ChartNoAxesCombined, ChevronDown, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { get, post } from '../lib/api'
import { DASH, fmtDate, fmtNum, fmtPct, fmtSigned } from '../lib/format'
import type { AxisRule, LinePoint, MacroStudy, StudyAxis, StudyEvent, StudyOutcome, StudyResult, StudySource } from '../lib/types'
import { TimeChart, type PaneSpec } from './charts/TimeChart'
import { SymbolSearch } from './symbols/SymbolSearch'
import { Delta, ErrorState, Pill, Segmented, Skeleton, Warnings } from './ui'

const field = 'rounded-lg border border-line-strong bg-surface-2 px-2 py-1.5 text-xs text-ink'
const axes: Record<StudyAxis, string> = {
  inflation: 'Inflación esperada',
  stock_bond: 'Acciones–bonos',
  credit_spread: 'Crédito HY',
}
const SPY = 'SPY@XASE'
const TLT = 'TLT@XNAS'
const levels: Record<string, string> = { 'macro:breakeven_10y': 'Breakeven 10A', 'macro:hy_oas': 'Spread HY' }

type Origin = { source: StudySource; target?: string; label?: string }

export function StudyButton({ source, target = SPY, label = 'Estudiar' }: Origin) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft"
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <ChartNoAxesCombined size={14} />{label}
    </button>
    {open && <StudyDrawer initial={source} initialTarget={target} close={() => setOpen(false)} />}
  </>
}

/** Commit a number on blur or Enter. Keep intermediate signs and decimals editable. */
export function NumberField({ label, value, min, max, placeholder, onCommit, optional = false, step = 'any' }: {
  label: string; value?: number | null; min?: number; max?: number; placeholder?: string
  onCommit: (n?: number) => void; optional?: boolean; step?: string
}) {
  return <input key={value ?? 'empty'} type="number" step={step} min={min} max={max} required={!optional}
    aria-label={label} placeholder={placeholder} className={clsx(field, 'num w-24')} defaultValue={value ?? ''}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
    onBlur={(e) => {
      const input = e.currentTarget
      if (!input.reportValidity()) { input.value = value == null ? '' : String(value); return }
      onCommit(input.value === '' ? undefined : input.valueAsNumber)
    }} />
}

function MacroControls({ source, change, result }: {
  source: MacroStudy; change: (s: MacroStudy) => void; result?: StudyResult
}) {
  const { rules } = source
  const update = (axis: StudyAxis, patch: Partial<AxisRule>) =>
    change({ ...source, rules: rules.map(r => r.axis === axis ? { ...r, ...patch } : r) })
  const preset = source.decile ? 'decile' : rules.some(r => r.threshold != null || r.operator) ? 'manual' : 'anchor'
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong className="font-medium">Todas las condiciones marcadas</strong>
      <Segmented label="Umbrales" size="sm" value={preset}
        options={[{ value: 'anchor', label: 'Referencia' }, { value: 'decile', label: 'Deciles' }]}
        onChange={v => change({ ...source, decile: v === 'decile', rules: rules.map(({ axis }) => ({ axis })) })} />
    </div>
    {(Object.keys(axes) as StudyAxis[]).map(axis => {
      const rule = rules.find(r => r.axis === axis)
      const applied = result?.rules.find(r => r.axis === axis)
      return <div key={axis} className="flex flex-wrap items-center justify-between gap-1 border-b border-line py-1.5">
        <label className="flex items-center gap-2 py-1">
          <input type="checkbox" className="size-4 accent-accent" checked={!!rule} disabled={!!rule && rules.length === 1}
            onChange={() => change({ ...source, rules: rule ? rules.filter(r => r.axis !== axis) : [...rules, { axis }] })} />
          <span>{axes[axis]}
            {applied && <span className="num block text-[11px] text-ink-2">
              P{fmtNum(applied.reference.value)} · {applied.reference.bars} datos · {fmtDate(applied.reference.observed)}
              {applied.reference.available !== applied.reference.observed && <span className="block">Disponible {fmtDate(applied.reference.available)}</span>}
            </span>}
          </span>
        </label>
        {rule && <div className="flex items-center gap-1">
          <select aria-label={'Dirección de ' + axes[axis]} className={field}
            value={rule.operator ?? applied?.operator ?? ''} onChange={e => update(axis, { operator: e.target.value as AxisRule['operator'] })}>
            <option value="" disabled>…</option><option value="<=">≤</option><option value=">=">≥</option>
          </select>
          <span className="text-ink-3">P</span>
          {source.decile ? <span className="num w-12">{applied?.threshold ?? DASH}</span> :
            <NumberField label={'Percentil de ' + axes[axis]} value={rule.threshold} optional min={0} max={100}
              placeholder={applied ? fmtNum(applied.threshold) : 'Auto'} onCommit={n => update(axis, { threshold: n })} />}
        </div>}
      </div>
    })}
    <div className="text-[11px] text-ink-2">Si no eliges fecha, se usa la referencia de hoy. Se buscan inicios hasta esa fecha.
      {!source.decile && ' Deja el percentil vacío para usar el valor sin redondear o escribe un umbral.'}</div>
    <div className="flex flex-wrap items-center gap-3">
      <label>Referencia <input aria-label="Fecha de referencia" type="date" className={field} value={source.reference ?? ''}
        onChange={e => change({ ...source, reference: e.target.value || undefined })} /></label>
      {rules.some(r => r.axis === 'credit_spread') && <label>HY <select className={field} value={source.coverage}
        onChange={e => change({ ...source, coverage: e.target.value as MacroStudy['coverage'] })}>
        <option value="growing">Desde 252 datos</option><option value="full">Exigir 1.260</option>
      </select></label>}
    </div>
  </div>
}

function StudyDrawer({ initial, initialTarget, close }: {
  initial: StudySource; initialTarget: string; close: () => void
}) {
  const [source, change] = useState(initial)
  const [since, setSince] = useState('')
  const [period, setPeriod] = useState('3M')
  const [target, setTarget] = useState(initialTarget)
  const body = { source, target, since: since || null }
  const q = useQuery({ queryKey: ['event-study', body], staleTime: 60_000,
    queryFn: () => post<StudyResult>('/event-studies/evaluate', body) })
  const title = source.kind === 'macro' ? 'Régimen macro' : source.kind === 'rotation'
    ? source.symbol + ' · Circuito semanal' : 'McClellan · NYSE'
  const targets = [...new Set([initialTarget, SPY, TLT, target])].filter(t => !levels[t])
  return <StudyDialog title={title} close={close}>
      {source.kind === 'macro' && <MacroControls source={source} change={change} result={q.data} />}
      {source.kind === 'rotation' && <div className="space-y-2">
        <div className="font-medium">Liderazgo → Debilitando → Rezagado → Mejorando → Liderazgo</div>
        <p className="text-ink-2">Primer cierre semanal que completa el circuito frente al resto del grupo. Desde 2005, solo semanas cerradas.</p>
        <label>Comparar con <select className={field} value={source.control}
          onChange={e => change({ ...source, control: e.target.value as typeof source.control })}>
          <option value="improving">Otros giros desde Mejorando</option><option value="all">Otras entradas en Liderazgo</option>
        </select></label>
      </div>}
      {source.kind === 'mcclellan' && <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <label>Desde ≤ <NumberField label="Nivel inferior" value={source.low} onCommit={n => change({ ...source, low: n! })}/></label>
          <label>Hasta ≥ <NumberField label="Nivel de recuperación" value={source.high} onCommit={n => change({ ...source, high: n! })}/></label>
          <label>En <NumberField label="Máximo de sesiones" min={1} max={2520} step="1" value={source.limit} optional placeholder="Sin límite"
            onCommit={n => change({ ...source, limit: n ?? null })}/> sesiones</label>
        </div>
        <p className="text-ink-2">Primera recuperación tras la última visita al nivel inferior. Cada nueva señal requiere volver a esa zona.</p>
        <label>Comparar con <select className={field} value={source.control}
          onChange={e => change({ ...source, control: e.target.value as typeof source.control })}>
          <option value="sessions">Sesiones elegibles</option><option value="crosses">Otros cruces al alza</option>
        </select></label>
      </div>}
      <div className="flex flex-wrap items-center gap-2">
        <label>Desde <input className={field} type="date" value={since} onChange={e => setSince(e.target.value)}/></label>
        {since && <button className="text-accent" onClick={() => setSince('')}>Toda la historia</button>}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <strong className="font-medium">Medir</strong>
        <Segmented label="Activo medido" size="sm" value={target} options={targets.map(k => ({
          value: k, label: targets.some(t => t !== k && t.split('@')[0] === k.split('@')[0]) ? k : k.split('@')[0], hint: k,
        }))} onChange={setTarget}/>
        <select className={field} aria-label="Medir variación en puntos básicos" value={levels[target] ? target : ''}
          onChange={e => setTarget(e.target.value)}>
          <option value="" disabled>Variación en pb…</option>
          {Object.entries(levels).map(([id, name]) => <option key={id} value={id}>{name} · pb</option>)}
        </select>
        <div className="min-w-52 flex-1"><SymbolSearch placeholder="Otro activo…" onPick={hit => setTarget(hit.key)}/></div>
      </div>
      {q.error ? <ErrorState error={q.error}/> : !q.data ? <Skeleton className="h-52"/> :
        <StudyResults key={JSON.stringify(body)} period={period} setPeriod={setPeriod} data={q.data} source={source} subset={(selected, start) => {
          if (source.kind === 'macro') change({ ...source, rules: source.rules.filter(r => selected.includes(r.axis)) })
          setSince(start)
        }}/>}
  </StudyDialog>
}

export function StudyDialog({ title, close, children, floating = false }: { title: string; close: () => void; children: ReactNode; floating?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return <dialog ref={ref} aria-label="Estudio rápido" onCancel={close}
    onClick={e => {
      if (e.target !== e.currentTarget) return
      const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect()
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) close()
    }}
    className={clsx('fixed max-w-full overflow-y-auto overscroll-contain border-line-strong bg-surface text-xs text-ink backdrop:bg-canvas/60',
      floating ? 'inset-0 m-auto h-[95dvh] max-h-[95dvh] w-[96vw] rounded-2xl border shadow-2xl' :
        'inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-[690px] border-l')}>
    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-5 py-4">
      <div><div className="eyebrow">Estudio rápido</div><h2 className="mt-1 text-lg font-semibold">{title}</h2></div>
      <button className="rounded-lg p-2 hover:bg-surface-3" aria-label="Cerrar estudio" onClick={close}><X size={18}/></button>
    </header>
    <div className="space-y-4 p-4 sm:p-5">
      {children}
    </div>
  </dialog>
}

function StudyResults({ data, source, subset, period, setPeriod }: {
  period: string; setPeriod: (period: string) => void
  data: StudyResult; source: StudySource; subset: (selected: StudyAxis[], start: string) => void
}) {
  const { events, measurement: m } = data
  const [day, select] = useState('')
  const cell = m.horizons.find(h => h.period === period)!
  const rotation = source.kind === 'rotation'
  const bp = m.unit === 'pb'
  const format = (v: number | null) => bp ? fmtSigned(v, 2, ' pb') : fmtPct(v)
  const unit = rotation ? 'semanas' : 'sesiones'
  const rows = new Map(m.outcomes.map(r => [r.day, r]))
  const counts = [
    [rotation ? 'Semanas' : 'Sesiones', data.bars],
    [rotation ? 'Entradas en liderazgo' : source.kind === 'mcclellan' ? 'Cruces al alza' : 'Coincidencias', data.matches],
    [rotation ? 'Circuitos' : source.kind === 'macro' ? 'Inicios' : 'Recuperaciones', events.length],
    ['Completos · ' + period, cell.count],
    ['Bloques · ' + period, cell.effective],
  ] as const
  return <>
    <div aria-live="polite">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
        <span className="text-ink-2">{data.start ? fmtDate(data.start) + ' – ' + fmtDate(data.end) : 'Sin ' + unit + ' elegibles'} · {levels[m.target] ?? m.target}</span>
        {cell.count > 0 && cell.low_power && <Pill tone="warn">Menos de 5 bloques</Pill>}
      </div>
      <dl className="grid grid-cols-3 gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-5">
        {counts.map(([k, v]) => <div key={k} className="flex flex-col justify-between">
          <dt className="text-[11px] text-ink-2">{k}</dt><dd className="num text-lg font-semibold">{fmtNum(v, 0)}</dd>
        </div>)}
      </dl>
      {!data.bars ? <p className="mt-2 text-warn">Historial insuficiente para estas condiciones.</p>
        : !events.length ? <p className="mt-2 text-ink-2">Sin señales confirmadas en este periodo.</p>
        : !cell.count && <p className="mt-2 text-warn">Sin resultados completos para {period}.</p>}
    </div>
    <Warnings items={[...data.warnings, ...m.warnings]}/>
    {!!data.coverage.length && <details open={!cell.count} className="rounded-lg border border-line p-3">
      <summary className="cursor-pointer font-medium">Comparar condiciones · inicios por combinación</summary>
      <div className="mt-2 text-ink-2">Selecciona un recuento para estudiar esa combinación.</div>
      <table className="mt-1 w-full text-right text-[11px]">
        <thead className="text-ink-2"><tr><th className="text-left font-medium">Ejes</th><th>Mismo periodo</th><th>Toda la historia</th></tr></thead>
        <tbody>{data.coverage.map(c => <tr key={c.axes.join()} className="border-t border-line">
          <td className="py-1 text-left">{c.axes.map(k => axes[k]).join(' + ')}</td>
          <td>{data.start ? <button className="num px-2 py-1.5 text-accent hover:underline" onClick={() => subset(c.axes, data.start!)}>{c.common_onsets}</button> : DASH}</td>
          <td>{c.start ? <button className="num py-1.5 text-accent hover:underline" onClick={() => subset(c.axes, '')}>{c.onsets} · {c.start.slice(0, 4)}–{data.end.slice(0, 4)}</button> : DASH}</td>
        </tr>)}</tbody>
      </table>
    </details>}
    <section>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <strong className="font-medium">{bp ? 'Variación posterior' : 'Retornos posteriores'}</strong>
        <Segmented label="Horizonte" size="sm" value={period} options={m.horizons.map(h => ({ value: h.period, label: h.period }))} onChange={setPeriod}/>
      </div>
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-line px-3 py-3 sm:grid-cols-4">
        {[
          ['Mediana', format(cell.median)], ['Media', format(cell.mean)],
          ['Positivos', cell.positive == null ? DASH : fmtNum(cell.positive, 1) + '%'],
          ['Mediana de referencia', format(cell.reference_median)],
        ].map(([label, value]) => <div key={label}>
          <div className="text-[11px] text-ink-2">{label}</div><div className="num mt-1 text-base font-semibold">{value}</div>
        </div>)}
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-2">
        Referencia · {data.comparison} ({fmtNum(cell.reference_count, 0)}).  {bp
          ? <>Diferencia entre los niveles conocidos al cierre de la señal y tras {cell.sessions} sesiones de ^SPX.</>
          : <>Desde la apertura siguiente hasta el cierre a {cell.sessions} sesiones del activo, sin costes.</>}
        {' '}Los bloques agrupan señales con ventanas solapadas.
      </p>
    </section>
    {!!events.length && <section>
      <div className="mb-1 flex justify-between text-ink-2"><span>Señal · abre una fecha para ver el gráfico</span><span>{period}</span></div>
      {events.toReversed().map(event => {
        const row = rows.get(event.day)!
        const ret = row.values[period]
        return <div key={event.day} className="border-t border-line">
          <button type="button" className="flex w-full items-center gap-2 py-2.5 text-left hover:bg-surface-2"
            aria-expanded={day === event.day} onClick={() => select(day === event.day ? '' : event.day)}>
            <ChevronDown size={14} className={clsx('text-ink-3', day === event.day && 'rotate-180')}/>
            <span className="flex-1">{fmtDate(event.day)}</span>
            {row.missing || row.unavailable.includes(period) ? 'Sin datos' : ret == null ? 'Pendiente' : <Delta value={ret} text={format(ret)}/>}
          </button>
          {day === event.day && <EventDetail event={event} row={row} period={period} target={m.target} rotation={rotation}/>}
        </div>
      })}
    </section>}
    <div className="text-[11px] text-ink-3">Estudio exploratorio · Motor {data.engine_version} · Cierres guardados</div>
  </>
}

export function EventDetail({ event, row, period, target, rotation, guides }: {
  event: StudyEvent; row: StudyOutcome; period: string; target: string; rotation: boolean; guides?: PaneSpec['series']
}) {
  const withSma = guides !== undefined
  const q = useQuery({ queryKey: ['study-window', target, row.chart_start, row.chart_end, withSma], enabled: !row.missing,
    queryFn: () => get<(LinePoint & { sma50?: number })[]>('/event-studies/window?' + new URLSearchParams({
      target, start: row.chart_start!, end: row.chart_end!, with_sma: String(withSma),
    })) })
  const exit = row.exits[period]
  const panes = useMemo<PaneSpec[]>(() => [{ series: [{
    type: 'line', id: 'target', label: levels[target] ? levels[target] + ' (%)' : target, data: q.data ?? [], color: 'var(--s1)',
    markers: [{ time: event.day, position: 'belowBar', shape: 'arrowUp', color: 'var(--accent)', text: 'Señal' },
      ...(exit ? [{ time: exit, position: 'aboveBar' as const, shape: 'circle' as const, color: 'var(--s3)', text: period }] : [])],
  }, ...(guides ?? []), ...(withSma ? [{
    type: 'line' as const, id: 'sma50', label: 'SMA50', color: 'var(--s4)', width: 1 as const,
    data: q.data?.flatMap(p => p.sma50 == null ? [] : [{ time: p.time, value: p.sma50 }]) ?? [],
  }] : [])] }], [target, q.data, event.day, exit, period, guides, withSma])
  return <div className="mb-3 space-y-2 rounded-lg bg-surface-2 p-3 text-ink-2">
    {event.evidence.map(e => <div key={e.label + e.observed} className="flex flex-wrap justify-between gap-1">
      <span>{e.label} {!rotation && <strong className="num text-ink">{e.bars ? 'P' : ''}{fmtNum(e.value)}</strong>}</span>
      <span>{e.bars && e.bars + ' datos · '}{fmtDate(e.observed)}{e.available && e.available !== e.observed && ' · disponible ' + fmtDate(e.available)}</span>
    </div>)}
    {!row.missing && <>
      <p className="border-t border-line pt-2">{levels[target] ? 'Nivel inicial' : 'Apertura'} {fmtDate(row.entry)} · Cierre {fmtDate(exit)}</p>
      {q.error ? <ErrorState error={q.error}/> : !q.data ? <Skeleton className="h-52"/> :
        <TimeChart height={210} panes={panes} rangeKey={event.day}/>}
    </>}
  </div>
}
