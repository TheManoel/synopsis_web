import clsx from 'clsx'
import { ChartCandlestick, CircleCheck, CircleX } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { DASH, fmtDate, fmtLevel, fmtNum, fmtPct, fmtShortDate, priceDecimals } from '../../lib/format'
import type { RectangleEpisode as Episode } from '../../lib/types'
import { TimeChart, type PaneSpec, type SeriesSpec } from '../charts/TimeChart'
import { EpisodePicker, StudyDialog } from '../studies/StudyDialog'
import { Pill, Segmented, Warnings } from '../ui'

type Phase = 'all' | 'impulse' | 'range' | 'break'
const phases: { value: Phase; label: string }[] = [
  { value: 'all', label: 'Todo' }, { value: 'impulse', label: 'Impulso' },
  { value: 'range', label: 'Distribución' }, { value: 'break', label: 'Ruptura' },
]
const keyOf = (e: Episode) => e.key + '/' + e.day
const percent = (v: number | null) => v == null ? DASH : fmtNum(v) + ' %'
const price = (v: number) => fmtLevel(v)
const threshold = (v: number) => fmtNum(v, Math.max(4, priceDecimals(v)))
const blue = 'var(--s1)', gold = 'var(--warn)', purple = 'var(--s7)'

function pricePane(e: Episode, phase: Phase): PaneSpec {
  const full = phase === 'all'
  const impulse = phase === 'impulse'
  const breakout = phase === 'break'
  const bars = impulse ? e.bars.filter(b => b.time <= e.first)
    : breakout ? e.bars.slice(-22)
    : full ? e.bars : e.bars.filter(b => b.time >= e.first && b.time < e.day)
  const first = bars[0].time, last = bars.at(-1)!.time
  const candles = bars.flatMap(({ time, open, high, low, close }) =>
    open == null || high == null || low == null || close == null ? [] : [{ time, open, high, low, close }])
  const series: SeriesSpec[] = [{
    id: 'price', label: 'Cierre', type: 'candles', format: price, data: candles,
    whitespace: bars.filter(b => b.open == null || b.high == null || b.low == null || b.close == null).map(b => b.time),
    markers: full || breakout ? [{ time: e.day, position: 'aboveBar', shape: 'circle',
      color: e.accepted ? 'var(--up)' : 'var(--down)', size: 1 }] : [],
  }]
  const events: PaneSpec['futureEvents'] = []
  const boundary = (time: string, text: string, color: string) =>
    events.push({ time, text, color, up: true, strong: false, arrow: false })
  if ((full || impulse) && e.prior_day && e.prior_close != null) {
    series.push({ id: 'prior', type: 'line', label: 'Cierre previo', color: purple, width: 1, dashed: true,
      data: bars.filter(b => b.time <= e.first).map(b => ({ time: b.time, value: e.prior_close })), format: price })
    boundary(first, 'Impulso', purple)
  }
  if (impulse) return { series, futureEvents: events,
    levels: [{ value: e.bottom, color: blue, dashed: true, label: 'Suelo', title: true }] }
  if (!breakout) {
    boundary(e.first, 'Distribución', blue)
    boundary(e.detected, 'Confirmación', 'var(--ink-2)')
    if (e.thirds.length) series.push({
      id: 'means', type: 'line', label: 'Media del tercio', color: gold, step: true, format: price,
      data: e.thirds.flatMap(t => bars.filter(b => b.time >= t.start && b.time <= t.end)
        .map(b => ({ time: b.time, value: t.mean }))),
    })
  }
  if (full || breakout) {
    boundary(e.day, e.accepted ? 'Ruptura' : 'Cruce', e.accepted ? 'var(--up)' : 'var(--down)')
    series.push({ id: 'threshold', type: 'line', label: 'Cierre exigido', color: 'var(--ink-2)', dashed: true,
      format: threshold, data: bars.slice(-22).map(b => ({ time: b.time, value: e.required_close })) })
  }
  return {
    series, futureEvents: events,
    zones: [{ id: 'rectangle', label: 'Rectángulo', color: blue, boxes: [{
      from: breakout ? first : e.first, start: e.detected < first ? first : e.detected, to: last,
      lower: e.bottom, upper: e.top, points: e.touches.filter(t => t.time >= first),
      text: 'Rango al romper de ' + price(e.bottom) + ' a ' + price(e.top) + ' · Detectado el ' + fmtDate(e.detected),
    }] }],
  }
}

function EpisodeChart({ e, phase }: { e: Episode; phase: Phase }) {
  const panes = useMemo(() => [pricePane(e, phase)], [e, phase])
  const notes: Record<string, string> = {}
  for (const t of e.touches) {
    const text = (t.side === 'T' ? 'Máximo' : 'Mínimo') + ' ' + price(t.value) + ' · Confirmado el ' + fmtDate(t.confirmed)
    notes[t.time] = [notes[t.time], text].filter(Boolean).join(' / ')
  }
  if (e.prior_day) notes[e.prior_day] = 'Referencia del impulso · 63 sesiones antes del primer toque'
  notes[e.day] = 'Cruce al cierre · La vela queda fuera de las tres medias.'
  return <TimeChart key={phase} panes={panes} height={365} notes={notes}/>
}

function Check({ ok, heading, value, children, active, onClick }: {
  ok: boolean; heading: string; value: string; children: ReactNode; active: boolean; onClick: () => void
}) {
  const Icon = ok ? CircleCheck : CircleX
  return <button type="button" aria-pressed={active} onClick={onClick}
    className={clsx('w-full rounded-xl border p-3.5 text-left hover:border-accent/70', active ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2')}>
    <span className="flex items-center justify-between gap-2 font-semibold">{heading}
      <span className={clsx('inline-flex items-center gap-1 text-[11px]', ok ? 'text-up' : 'text-down')}>
        <Icon size={14}/>{ok ? 'Cumple' : 'No cumple'}
      </span>
    </span>
    <span className="num my-1.5 block text-lg font-semibold">{value}</span>
    <span className="block leading-relaxed text-ink-2">{children}</span>
  </button>
}

function Analysis({ e }: { e: Episode }) {
  const [phase, setPhase] = useState<Phase>('all')
  const focus = (p: Phase) => ({ active: phase === p, onClick: () => setPhase(phase === p ? 'all' : p) })
  const missing = e.bars.some(b => b.open == null || b.high == null || b.low == null || b.close == null)
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-semibold">{e.name}</h3>
        <span className="text-ink-2">{e.key} · {fmtDate(e.day)}</span>
        <Pill tone={e.accepted ? 'up' : 'down'}>{e.accepted ? 'Señal de entrada' : 'Cruce descartado'}</Pill>
        {e.provisional && <Pill tone="warn">Provisional</Pill>}
      </div>
      <Segmented label="Fase del episodio" options={phases} value={phase} onChange={setPhase}/>
    </div>
    {missing && <Warnings items={['Hay velas incompletas. Se muestran como huecos en el gráfico.']}/>}
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-3">
        <section className="min-w-0 rounded-xl border border-line p-3">
          <EpisodeChart key={keyOf(e)} e={e} phase={phase}/>
          <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-ink-2">
            <span>Suelo <b className="num text-ink">{price(e.bottom)}</b></span>
            <span>Techo <b className="num text-ink">{price(e.top)}</b></span>
            <span>{e.duration} sesiones</span>
            <span>{e.bottom_legs} visitas al suelo · {e.top_legs} al techo</span>
            <span>{e.traversals ?? DASH} recorridos entre cuartos extremos</span>
          </div>
        </section>
        <div className="grid gap-3 sm:grid-cols-3">
          {e.thirds.map((t, i) => <div key={t.start} className="space-y-2 rounded-xl bg-surface-2 p-3">
            <div className="flex items-center justify-between gap-1">
              <strong>Tercio {i + 1}</strong>
              <span className="text-[11px] text-ink-2">{fmtShortDate(t.start)} – {fmtShortDate(t.end)}</span>
            </div>
            <div className="num flex justify-between text-ink-2">Media {price(t.mean)}<b className="text-ink">{percent(t.position_pct)}</b></div>
            <div className="relative h-1.5 rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-warn" style={{ width: t.position_pct + '%' }}/>
              <div className="absolute inset-y-0 left-1/2 border-l border-ink-2"/>
            </div>
          </div>)}
        </div>
        <p className="text-[11px] leading-relaxed text-ink-2">
          El suelo equivale al 0 % y el techo al 100 %. Las tres medias excluyen la ruptura.
          El rango se reconstruye con los niveles de ese día. El trazo discontinuo azul precede a la detección del {fmtDate(e.detected)}.
          Los puntos marcan pivotes confirmados cinco sesiones después.
        </p>
      </div>
      <aside className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
        <Check heading="1 · Impulso previo" value={fmtLevel(e.prior_close) + ' · Suelo ' + price(e.bottom)}
          ok={e.impulse_ok} {...focus('impulse')}>
          {e.prior_close == null ? 'Falta el cierre de referencia de 63 sesiones antes del primer toque.' :
            <>El cierre del {fmtDate(e.prior_day)} debe quedar bajo el suelo. En las 63 sesiones hasta el primer toque del {fmtDate(e.first)} el precio varió {fmtPct(e.impulse_pct)}.</>}
        </Check>
        <Check heading="2 · Distribución" value={percent(e.balance_pct)} ok={e.balance_ok} {...focus('range')}>
          Diferencia entre la mayor y la menor media. Máximo permitido de {percent(e.max_balance_pct)} de la altura.
          Los recorridos son informativos.
        </Check>
        <Check heading="3 · Ruptura" value={percent(e.extension_pct)} ok={e.extension_ok} {...focus('break')}>
          El cierre de {price(e.close)} cruzó el techo de {price(e.top)}. Se exige al menos un {percent(e.min_extension_pct)} de la altura, equivalente a cerrar en {threshold(e.required_close)} o por encima.
        </Check>
      </aside>
    </div>
  </>
}

type Filter = 'all' | 'accepted' | 'rejected'

function EpisodeBrowser({ episodes, initial, close }: { episodes: Episode[]; initial?: Episode; close: () => void }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, select] = useState(initial ? keyOf(initial) : '')
  const visible = episodes.filter(e => filter === 'all' || e.accepted === (filter === 'accepted'))
  const e = visible.find(item => keyOf(item) === selected) ?? visible[0]
  return <StudyDialog floating title="Ruptura alcista de rectángulo" eyebrow="Análisis de episodios" close={close}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
      <EpisodePicker value={e ? keyOf(e) : ''} options={visible.map(item => ({
        value: keyOf(item), label: [item.key, fmtDate(item.day), item.accepted ? 'Señal' : 'Descartado'].join(' · '),
      }))} onChange={select}/>
      <Segmented label="Resultado del cruce" value={filter} onChange={setFilter} options={[
        { value: 'all', label: 'Todos' }, { value: 'accepted', label: 'Señales' }, { value: 'rejected', label: 'Descartados' },
      ]}/>
    </div>
    {e ? <Analysis key={keyOf(e)} e={e}/> : <p>No hay episodios con este resultado.</p>}
  </StudyDialog>
}

export function RectangleStudy({ episodes, target }: { episodes: Episode[]; target?: Pick<Episode, 'key' | 'day'> }) {
  const [open, setOpen] = useState(false)
  if (!episodes?.length) return null
  const initial = target && episodes.find(e => e.key === target.key && e.day === target.day)
  if (target && !initial) return null
  const dialog = open && <EpisodeBrowser episodes={episodes} initial={initial} close={() => setOpen(false)}/>
  if (initial) return <span onClick={event => event.stopPropagation()}>
    <button type="button" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-accent hover:bg-accent-soft"
      aria-haspopup="dialog" aria-label={'Analizar ' + initial.key + ' del ' + fmtDate(initial.day)} onClick={() => setOpen(true)}>
      <ChartCandlestick size={15}/>Analizar
    </button>
    {dialog}
  </span>
  return <div className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
    <div>
      <h3 className="text-sm font-semibold">Cruces del techo</h3>
      <p className="mt-1 text-xs text-ink-2">Revisa el impulso, las tres medias y la extensión de cada cruce, incluidos los descartados.</p>
    </div>
    <button type="button" className="inline-flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-xs font-medium text-accent hover:underline"
      aria-haspopup="dialog" onClick={() => setOpen(true)}><ChartCandlestick size={16}/>Analizar episodios ({episodes.length})</button>
    {dialog}
  </div>
}
