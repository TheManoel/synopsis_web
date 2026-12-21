import { useMemo, useState } from 'react'
import clsx from 'clsx'
import { fmtDate, fmtLevel, fmtNum, fmtSigned, fmtShortDate } from '../../lib/format'
import { useWidth } from '../charts/useSize'
import { Segmented } from '../ui'
import { EpisodeRotation } from './EpisodeRotation'
import { point, quadrant, type Definition, type Detail, type Views } from './types'

const ink = 'var(--ink)', muted = 'var(--ink-2)', blue = 'var(--s1)', purple = 'var(--s7)'
const green = 'var(--up)', amber = 'var(--warn)', reference = 'var(--s5)'
type Props = { req: Definition; detail: Detail; views: Views }

export function TurnChart({ req, detail: d, views }: Props) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [zoom, setZoom] = useState('all')
  const [cursor, setCursor] = useState<number>()
  const { event, decision, entry, finish } = d.episode
  const center = decision
  const destination = req.path[req.path.length-1]
  const weekly = useMemo(() => new Map(d.rotation.map(f => [f.day, f.members[d.symbol]])), [d])
  const [when, setWhen] = useState('cursor')
  const last = d.offset + d.points.length - 1
  const lo = zoom === 'all' ? d.offset : Math.max(d.offset, event - 8)
  const hi = zoom === 'all' ? last : Math.min(last, center + 8)
  const visible = (i: number | null): i is number => i != null && i >= lo && i <= hi
  const idx = Array.from({ length: hi - lo + 1 }, (_, i) => i + lo)
  const at = (i: number) => point(d, i)!
  const left = 54, right = width - 14, step = (right - left) / idx.length
  const x = (i: number) => left + (i - lo + .5) * step
  const compare = views.benchmark && d.benchmark.base != null
  const indexed = (i: number) => d.benchmark.series[i - d.offset]
  const close = (i: number) => compare ? indexed(i).etf_close : at(i).close
  const open = (i: number) => compare ? indexed(i).etf_open : at(i).open
  const reading = (i: number) => weekly.get(at(i).week ?? '')
  const bottom = 312
  const lane = bottom + 40
  const measureLane = lane + 33
  const ticks = Math.min(idx.length, Math.max(2, Math.floor((right - left) / 66)))
  const current = visible(cursor ?? null) ? cursor! : center
  const quote = at(current)
  const marks = [
    { i: event, key: 'G', color: blue, price: close(event) },
    { i: decision === event ? null : decision, key: 'D', color: amber, price: visible(decision) ? close(decision) : null },
    { i: entry, key: 'E', color: green, price: visible(entry) ? open(entry) : null },
    { i: finish, key: 'F', color: ink, price: visible(finish) ? (req.sessions == null ? open(finish) : close(finish)) : null },
  ]
  function band(start: number | null, stop: number | null, y: number, height: number, color: string, opacity: number) {
    if (start == null || stop == null || start > hi || stop < lo || stop < start) return null
    const a = x(Math.max(lo, start)) - step / 2
    const b = x(Math.min(hi, stop)) + step / 2
    return <rect x={a} width={Math.max(1, b - a)} y={y} height={height} rx={2} fill={color} opacity={opacity}/>
  }
  function panel(top: number, base: number, rrg: boolean) {
    const lines = rrg ? [{ color: blue, read: (i: number) => reading(i)?.ratio ?? null }, { color: purple, read: (i: number) => reading(i)?.momentum ?? null }]
      : [{ color: ink, read: close }]
    if (!rrg && compare) lines.push({ color: reference, read: i => indexed(i).reference })
    const values = lines.flatMap(l => idx.map(l.read)).filter((v): v is number => v != null)
    if (rrg) values.push(100)
    if (!rrg) for (const mark of marks) if (visible(mark.i) && mark.price != null) values.push(mark.price)
    if (!values.length) return <text x={left} y={top + 36} fill={muted}>Sin datos en este intervalo</text>
    const min = Math.min(...values), max = Math.max(...values), pad = Math.max(.01, (max - min) * .1)
    const y = (v: number) => base - (v - min + pad) * (base - top) / (max - min + pad * 2)
    const occupied: number[] = []
    return <>
      {(min === max ? [min] : [min, (min + max) / 2, max]).map(v => <g key={v}>
        <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="var(--line-strong)"/>
        <text x={left - 6} y={y(v) + 4} textAnchor="end" fill={muted}>{fmtLevel(v)}</text>
      </g>)}
      {rrg ? <line x1={left} x2={right} y1={y(100)} y2={y(100)} stroke={muted} strokeDasharray="3 3"/> : band(entry, finish ?? hi, top, base - top, green, .12)}
      {lines.map(l => {
        let path = '', connected = false
        for (const i of idx) {
          const v = l.read(i)
          if (v != null) path += connected && rrg ? 'H' + x(i) + 'V' + y(v) : (connected ? 'L' : 'M') + x(i) + ' ' + y(v)
          connected = v != null
        }
        return <path key={l.color} d={path} fill="none" stroke={l.color} strokeDasharray={l.color === reference ? '5 3' : undefined} strokeWidth={1.8} strokeLinejoin="round"/>
      })}
      {!rrg && marks.map(({ key, color, i, price }) => {
        if (!visible(i) || price == null) return null
        let row = 0
        while (Math.abs(occupied[row] - x(i)) < 14) row++
        occupied[row] = x(i)
        const label = 11 + row * 12
        return <g key={key}>
          <line x1={x(i)} x2={x(i)} y1={label + 4} y2={base} stroke={color} strokeDasharray="3 4"/>
          <text x={x(i)} y={label} textAnchor="middle" fill={color} fontWeight={700}>{key}</text>
          <circle cx={x(i)} cy={y(price)} r={4} fill={color} stroke="var(--surface)"/>
        </g>
      })}
      {rrg && lines.map(l => <g key={l.color}>{idx.map(i => {
        const v = l.read(i)
        return at(i).week === at(i).day && v != null && <circle key={i} cx={x(i)} cy={y(v)} r={2.6} fill={l.color}/>
      })}</g>)}
    </>
  }

  const intervals = idx.filter(i => at(i).quadrant === destination && (i === lo || at(i - 1).quadrant !== destination))
  const legend = (label: string, color: string) => <span className="inline-flex items-center gap-1"><i className="h-0.5 w-3.5" style={{ backgroundColor: color }}/>{label}</span>
  return <div className="@container">
    <div className={clsx('grid min-w-0 items-start gap-4', views.rotation && '@min-[820px]:grid-cols-[minmax(0,1.35fr)_minmax(350px,1fr)]')}>
    <div ref={ref} className="min-w-0 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-2 text-[11px] text-ink-2">
        {legend(compare ? d.symbol : 'Cierre', ink)}
        {compare && legend(d.benchmark.label, reference)}
        {legend('RS-Ratio', blue)}{legend('RS-Momentum', purple)}
        {entry != null && legend('Medición', green)}
      </div>
      <Segmented size="sm" label="Zoom del episodio" value={zoom}
        options={[{ value: 'all', label: 'Tramo completo' }, { value: 'decision', label: 'Ver giro' }]}
        onChange={v => { setCursor(undefined); setZoom(v) }}/>
    </div>
    {compare && <p className="text-[11px] text-ink-2">Base 100 al cierre del {fmtDate(d.benchmark.base)} · La rentabilidad del estudio sigue midiendo el ETF desde la apertura de entrada.</p>}
    {width > 100 && <svg width={width} height={measureLane + 24} className="block touch-pan-y text-[11px] num" role="img"
      aria-label={'Precios, confirmación y tramos de ' + d.symbol + ' del ' + fmtDate(at(lo).day) + ' al ' + fmtDate(at(hi).day)}
      onPointerMove={e => setCursor(Math.max(lo, Math.min(hi, lo + Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / step))))}>
      {panel(49, 184, false)}
      <text x={left} y={205} fontWeight={600} fill={ink}>RRG semanal</text>
      {panel(215, bottom, true)}
      {Array.from({ length: ticks }, (_, j) => {
        const i = ticks === 1 ? lo : Math.round(lo + j * (hi - lo) / (ticks - 1))
        return <text key={i} x={x(i)} y={bottom + 17} textAnchor={j === 0 ? 'start' : j === ticks - 1 ? 'end' : 'middle'} fill={muted}>{fmtShortDate(at(i).day)}</text>
      })}
      <text x={1} y={lane} fill={purple}>{quadrant[destination]} semanal</text>
      {band(lo, hi, lane + 5, 8, 'var(--surface-3)', 1)}
      {intervals.map(start => {
        let stop = start
        while (stop < hi && at(stop + 1).quadrant === destination) stop++
        return <g key={start}>{band(start, stop, lane + 5, 8, purple, .85)}</g>
      })}
      <text x={1} y={measureLane} fill={green}>Tramo medido</text>
      {band(lo, hi, measureLane + 5, 8, 'var(--surface-3)', 1)}
      {band(entry, finish ?? (entry != null ? hi : null), measureLane + 5, 8, green, .85)}
      <line x1={x(current)} x2={x(current)} y1={48} y2={measureLane + 16} stroke={muted} opacity={.65} strokeDasharray="2 3"/>
    </svg>}
    <div className="rounded-lg bg-surface-2 px-3 py-2 text-[11px] leading-relaxed text-ink-2">
      <strong className="font-medium text-ink">{fmtDate(quote.day)} · {current === event ? 'Giro' : (current > event ? '+' : '') + (current - event) + ' ses.'}
        {' · '}{quote.quadrant ? quadrant[quote.quadrant] : 'Sin cuadrante'}
        {current === decision && ' · Decisión'}{current === entry && ' · Entrada'}{current === finish && ' · Fin'}</strong>
      <div className="num">Apertura {fmtLevel(quote.open)} · Cierre {fmtLevel(quote.close)}
        {quote.week && <> · RS-Ratio {fmtNum(reading(current)?.ratio, 3)} · RS-Momentum {fmtNum(reading(current)?.momentum, 3)}</>}
      </div>
      {compare && <div className="num">
        {d.benchmark.label} · Cierre {fmtLevel(indexed(current).close)} · Base 100{' · '}
        <strong className="text-ink">{d.symbol} {fmtNum(close(current))}</strong> / <strong style={{ color: reference }}>{d.benchmark.label} {fmtNum(indexed(current).reference)}</strong>
      </div>}
      <input className="mt-1 w-full accent-accent" type="range" min={lo} max={hi} value={current} aria-label="Inspeccionar sesión"
        aria-valuetext={fmtDate(quote.day)} onChange={e => setCursor(e.target.valueAsNumber)}/>
    </div>
    </div>
    {views.rotation && <EpisodeRotation req={req} detail={d} cursor={current} when={when} setWhen={setWhen}/>}
    </div>
    <div className="mt-4 flex flex-wrap items-center justify-between gap-1">
      <strong>Movimiento semanal · Puntos RRG</strong>
      <span className="text-[11px] text-ink-2">Selecciona un cierre para verlo en el gráfico.</span>
    </div>
    <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-line">
      <table className="w-full whitespace-nowrap text-right text-[11px] num">
        <thead className="sticky top-0 bg-surface-2 text-ink-2">
          <tr>{['Cierre','Cuadrante','Ratio','Momentum','Δ Ratio','Δ Mom.','Salto','Dist. al centro','Cola ' + req.tail_weeks + ' sem.'].map(h =>
            <th key={h} className="p-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>{d.episode.moves.map(m => {
          const i = d.offset + d.points.findIndex(p => p.day === m.day)
          const selected = quote.week === m.day
          const inspect = () => { setZoom('all'); setCursor(i); setWhen('cursor') }
          return <tr key={m.day} className={clsx('cursor-pointer border-t border-line hover:bg-surface-2', selected && 'bg-accent-soft text-accent', d.episode.circuit.includes(m.day) && 'font-semibold')} onClick={inspect}>
            <td className="p-2"><button aria-pressed={selected} className="text-accent hover:underline">{fmtDate(m.day)}</button></td>
            <td className="p-2">{quadrant[m.quadrant]}{i === event ? ' · G' : i === decision ? ' · D' : ''}</td>
            {[fmtNum(m.ratio,3),fmtNum(m.momentum,3),fmtSigned(m.delta_ratio,3),fmtSigned(m.delta_momentum,3),fmtNum(m.jump,3),fmtNum(m.distance,3),fmtNum(m.tail,3)].map((v,j) =>
              <td key={j} className="p-2">{v}</td>)}
          </tr>
        })}</tbody>
      </table>
    </div>
  </div>
}
