import { useMemo, useState } from 'react'
import { fmtDate, fmtNum } from '../../lib/format'
import { QUADRANT_COLOR } from '../../lib/rotation'
import { RotationMap, type MapGroup } from '../charts/RotationMap'
import { Segmented } from '../ui'
import { field, point, quadrant, type Definition, type Detail } from './types'

type Props = { req: Definition; detail: Detail; cursor: number; when: string; setWhen: (v: string) => void }

export function EpisodeRotation({ req, detail: d, cursor, when, setWhen }: Props) {
  const [tail, setTail] = useState(req.tail_weeks + 1)
  const [single, setSingle] = useState(true)
  const [focus, setFocus] = useState(d.symbol)
  const { event, decision, entry, finish } = d.episode
  // At an opening the same day's weekly close is not available yet.
  const steps = [
    { key: 'cursor', label: 'Seguir cursor', i: cursor, open: false },
    { key: 'event', label: 'Giro', i: event, open: false },
    ...(decision === event ? [] : [{ key: 'decision', label: 'Decisión', i: decision, open: false }]),
    { key: 'entry', label: 'Entrada', i: entry, open: true },
    { key: 'finish', label: 'Fin', i: finish, open: req.sessions == null },
  ]
  const step = steps.find(s => s.key === when && point(d, s.i)) ?? steps[0]
  const at = step.i ?? cursor
  const week = point(d, step.open ? at - 1 : at)?.week
  const index = d.rotation.findIndex(frame => frame.day === week)
  const groups = useMemo<MapGroup[]>(() => {
    if (index < 0) return []
    const symbols = single ? [d.symbol] : Object.keys(d.rotation[index].members)
    return symbols.map(symbol => {
      const points = []
      for (let j = index; j >= 0 && points.length < tail; j--) {
        const frame = d.rotation[j]
        const p = frame.members[symbol]
        if (!p) break
        points.unshift(p)
        if (!frame.adjacent) break
      }
      return { symbol, label: symbol, points }
    })
  }, [d, index, single, tail])
  const domain = useMemo(() => groups.flatMap(g => g.points), [groups])
  const frame = d.rotation[index]
  const selected = !single && frame?.members[focus] ? focus : d.symbol
  const head = frame?.members[selected]
  return <section aria-label="RRG del episodio" className="min-w-0 space-y-3 rounded-xl border border-line p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>RRG semanal</strong>
      <select aria-label="Momento del RRG" value={step.key} className={field} onChange={e => setWhen(e.target.value)}>
        {steps.map(s => <option key={s.key} value={s.key} disabled={!point(d,s.i)}>{s.label}</option>)}
      </select>
    </div>
    <div className="text-[11px] leading-relaxed text-ink-2">
      {step.open ? 'Apertura' : 'Cierre'} del {fmtDate(point(d, at)?.day)} · Semana cerrada el <strong className="text-ink">{fmtDate(week)}</strong>
    </div>
    {head ? <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented size="sm" label="Grupos del RRG" value={single ? 'one' : 'all'} onChange={v => setSingle(v === 'one')}
          options={[{ value: 'all', label: 'Universo' }, { value: 'one', label: 'Solo ' + d.symbol }]}/>
        <Segmented size="sm" label="Cola del episodio" value={tail} onChange={setTail}
          options={[...new Set([req.tail_weeks + 1, 4, 8, 12])].map(value => ({
            value, label: value === req.tail_weeks + 1 ? 'Cola' : value + ' ptos.',
          }))}/>
      </div>
      <RotationMap groups={groups} domainPoints={domain} selected={selected} onSelect={setFocus} height={355}/>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-surface-2 p-2 text-[11px]">
        <strong>{selected}</strong>
        <span style={{color: QUADRANT_COLOR[head.quadrant]}}>{quadrant[head.quadrant]}</span>
        <span className="num">RS-Ratio {fmtNum(head.ratio, 2)}</span>
        <span className="num">RS-Momentum {fmtNum(head.momentum, 2)}</span>
        {selected !== d.symbol && <button className="text-accent hover:underline" onClick={() => setFocus(d.symbol)}>Volver a {d.symbol}</button>}
      </div>
      <p className="text-[11px] text-ink-2">{tail === req.tail_weeks + 1 ? 'Cola del estudio' : 'Trayectoria'} · Hasta {tail} puntos semanales frente a la cesta de pares. {single ? 'Se muestra la trayectoria del ETF.' : 'Selecciona otro grupo para consultar sus valores.'}</p>
    </> : <p className="rounded-lg bg-surface-2 p-3 text-ink-2">Sin lectura semanal confirmada para esta fecha.</p>}
  </section>
}
