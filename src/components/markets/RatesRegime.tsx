import { StudyButton } from '../QuickStudy'
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { useFxPositioning, useRatesRegime } from '../../lib/api'
import { DASH, fmtDate, fmtNum, fmtSigned } from '../../lib/format'
import type { CotPosition, RegimeAxis, RegimeTone } from '../../lib/types'
import { TimeChart, type PaneSpec } from '../charts/TimeChart'
import { Sparkline } from '../charts/Sparkline'
import { Card, ErrorState, InfoTip, Pill, Segmented, Skeleton, Warnings } from '../ui'

const SERIES = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)', 'var(--s8)']

/** Semantic tone of the core → pill colour. */
const PILL: Record<RegimeTone, 'up' | 'down' | 'warn' | 'accent' | 'neutral'> = {
  risk_on: 'up',
  risk_off: 'down',
  inflation: 'warn',
  disinflation: 'accent',
  neutral: 'neutral',
  unknown: 'neutral',
}
const TONE_LABEL: Record<RegimeTone, string> = {
  risk_on: 'Apetito por riesgo',
  risk_off: 'Aversión al riesgo',
  inflation: 'Inflacionista',
  disinflation: 'Desinflacionista',
  neutral: 'Neutral',
  unknown: 'Sin datos',
}

function PercentileBar({ value, bars }: { value: number | null; bars: number }) {
  if (value == null) return null
  const years = bars >= 1260 ? '5 años' : `${bars} observaciones`
  return (
    <div className="mt-2" title={`Percentil ${fmtNum(value, 0)} de ${years}: ${fmtNum(value, 0)} % de las sesiones estuvo por debajo o igual`}>
      <div className="relative h-1 rounded-full bg-surface-3">
        <div className="absolute top-1/2 h-2.5 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink-2" style={{ left: `${value}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-ink-3">
        <span>mín.</span>
        <span className="num">pctl {fmtNum(value, 0)}</span>
        <span>máx.</span>
      </div>
    </div>
  )
}

function AxisTile({ axis, onSelect }: { axis: RegimeAxis; onSelect?: (key: string) => void }) {
  const target = axis.sources.find((s) => s.startsWith('ratio:') || s.startsWith('spread:')) ?? axis.sources[0]
  return (
    <button
      type="button"
      onClick={() => target && onSelect?.(target)}
      className="flex h-full flex-col rounded-xl border border-line bg-surface p-3 text-left transition-colors hover:bg-surface-2"
      title={target ? 'Ver en el gráfico' : undefined}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-ink-2">
          {axis.label}
          <InfoTip text={axis.explain} />
        </span>
        <Pill tone={PILL[axis.tone]} title={TONE_LABEL[axis.tone]}>
          {axis.state_label}
        </Pill>
      </div>
      <div className="num mt-2 text-[12px] leading-snug text-ink">{axis.headline}</div>
      <p className="mt-1.5 text-[11px] leading-snug text-ink-3">{axis.detail}</p>
      <div className="mt-auto">
        <PercentileBar value={axis.percentile} bars={axis.percentile_bars} />
      </div>
    </button>
  )
}

/** Régimen de tipos, inflación y riesgo: una lectura por eje, calculada en el core. */
export function RegimeBoard({ onSelect }: { onSelect?: (key: string) => void }) {
  const q = useRatesRegime(504)
  return (
    <Card
      title="Régimen: tipos, inflación y riesgo"
      subtitle={q.data ? `Cierres guardados a ${fmtDate(q.data.as_of)} · pulsa un eje para verlo en el gráfico` : ' '}
    >
      {q.error ? (
        <ErrorState error={q.error} />
      ) : !q.data ? (
        <Skeleton className="h-[220px]" />
      ) : (
        <>
          <p className="mb-4 text-sm text-ink">{q.data.summary}</p>
          <div className="space-y-4">
            {q.data.groups.map((g) => {
              const axes = q.data!.axes.filter((a) => a.group === g.code)
              return axes.length ? (
                <div key={g.code}>
                  <div className="eyebrow mb-2">{g.label}</div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {axes.map((a) => (
                      <div key={a.code} className="flex flex-col">
                        <AxisTile axis={a} onSelect={onSelect} />
                        {a.study_axis && <div className="mt-1 self-end">
                          <StudyButton source={{ kind: 'macro', coverage: 'growing', rules: [{ axis: a.study_axis }] }} />
                        </div>}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null
            })}
          </div>
          <Warnings items={q.data.warnings} className="mt-3" />
        </>
      )}
    </Card>
  )
}

const CORR_RANGES = [
  { value: 252, label: '1A' },
  { value: 1260, label: '5A' },
  { value: 2520, label: '10A' },
  { value: 0, label: 'Todo' },
]

/** Correlación móvil acciones–bonos: el termómetro del régimen de inflación. */
export function StockBondCard() {
  const q = useRatesRegime(504)
  const [bars, setBars] = useState(2520)
  const d = q.data
  const panes = useMemo<PaneSpec[]>(() => {
    if (!d) return []
    const pts = bars ? d.stock_bond.slice(-bars) : d.stock_bond
    return [
      {
        levels: [
          { value: 0, label: '' },
          { value: d.corr_zone, label: '', dashed: true, color: 'var(--warn)' },
          { value: -d.corr_zone, label: '', dashed: true, color: 'var(--accent)' },
        ],
        series: [
          {
            type: 'line', id: 'corr', label: `Correlación ${d.corr_window} sesiones`, color: 'var(--s1)', width: 2,
            format: (v: number) => fmtSigned(v, 2), data: pts.map((p) => ({ time: p.time, value: p.value })),
          },
        ],
      },
    ]
  }, [d, bars])
  const axis = d?.axes.find((a) => a.code === 'stock_bond')
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          Correlación acciones–bonos {axis && <InfoTip text={axis.explain} />}
        </span>
      }
      subtitle={`S&P 500 frente a TLT, rendimientos diarios en ${d?.corr_window ?? 63} sesiones. Sobre la línea naranja, los bonos no cubren (régimen de inflación); bajo la azul, cubren.`}
      actions={<Segmented size="sm" label="Ventana" value={bars} options={CORR_RANGES} onChange={setBars} />}
    >
      {q.error ? <ErrorState error={q.error} /> : !d ? <Skeleton className="h-[260px]" /> : <TimeChart panes={panes} height={260} rangeKey={`corr|${bars}`} />}
    </Card>
  )
}

const CURVE_RANGES = [
  { value: 252, label: '1A' },
  { value: 504, label: '2A' },
  { value: 1260, label: '5A' },
]

/** Régimen de la curva día a día: cambio de pendiente coloreado por estado, y la pendiente. */
export function CurveRegimeCard() {
  const [bars, setBars] = useState(504)
  const q = useRatesRegime(bars)
  const d = q.data
  const colorOf = useMemo(() => {
    const idx = new Map((d?.curve_states ?? []).map((s, i) => [s.state, i]))
    return (state: string) => (state === 'quiet' ? 'var(--line-strong)' : SERIES[(idx.get(state) ?? 0) % SERIES.length])
  }, [d])
  const labelOf = useMemo(() => new Map((d?.curve_states ?? []).map((s) => [s.state, s.label])), [d])
  const panes = useMemo<PaneSpec[]>(() => {
    if (!d) return []
    return [
      {
        title: `Cambio de pendiente en ${d.curve_window} sesiones (pb)`,
        stretch: 2,
        levels: [{ value: 0, label: '' }],
        series: [
          {
            type: 'histogram', id: 'dslope', label: 'Cambio de pendiente', color: 'var(--s1)',
            format: (v: number) => `${fmtSigned(v, 0)} pb`,
            data: d.curve.map((p) => ({ time: p.time, value: p.d_slope, color: colorOf(p.state) })),
          },
        ],
      },
      {
        title: `Pendiente ${d.curve_long_label} − ${d.curve_short_label} (pb)`,
        levels: [{ value: 0, label: '' }],
        series: [
          {
            type: 'line', id: 'slope', label: 'Pendiente', color: 'var(--ink-2)', width: 2,
            format: (v: number) => `${fmtNum(v, 0)} pb`, data: d.curve.map((p) => ({ time: p.time, value: p.slope })),
          },
        ],
      },
    ]
  }, [d, colorOf])
  const notes = useMemo(
    () =>
      Object.fromEntries(
        (d?.curve ?? []).map((p) => [
          p.time,
          `${labelOf.get(p.state)} · ${d!.curve_short_label} ${fmtSigned(p.d_short, 0)} pb, ${d!.curve_long_label} ${fmtSigned(p.d_long, 0)} pb`,
        ]),
      ),
    [d, labelOf],
  )
  const axis = d?.axes.find((a) => a.code === 'curve')
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          Régimen de la curva {axis && <InfoTip text={axis.explain} />}
        </span>
      }
      subtitle={d ? `${d.curve_long_label} frente a ${d.curve_short_label}; cada barra es el mes que termina ese día` : ' '}
      actions={<Segmented size="sm" label="Ventana" value={bars} options={CURVE_RANGES} onChange={setBars} />}
    >
      {q.error ? (
        <ErrorState error={q.error} />
      ) : !d ? (
        <Skeleton className="h-[320px]" />
      ) : (
        <div className={clsx(q.isPlaceholderData && 'is-stale')}>
          <TimeChart panes={panes} height={320} rangeKey={`curve|${bars}`} notes={notes} />
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-ink-2">
            {d.curve_states.map((s) => (
              <span key={s.state} className="inline-flex items-center gap-1.5" title={s.detail}>
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: colorOf(s.state) }} />
                {s.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

const ZONE: Record<CotPosition['zone'], { label: string; tone: 'warn' | 'neutral' } | null> = {
  crowded_long: { label: 'Largos extremos', tone: 'warn' },
  crowded_short: { label: 'Cortos extremos', tone: 'warn' },
  neutral: null,
  unknown: { label: 'Sin datos', tone: 'neutral' },
}

const pp = (v: number | null) => (v == null ? DASH : `${fmtSigned(v, 1)} pp`)

function PositionRow({ p, strong }: { p: CotPosition; strong?: boolean }) {
  const zone = ZONE[p.zone]
  return (
    <tr className={clsx('border-t border-line', strong && 'bg-surface-2')}>
      <td className="px-4 py-2.5">
        <div className={clsx('text-ink', strong ? 'font-semibold' : 'font-medium')}>{p.label}</div>
        <div className="text-[11px] text-ink-3">positivo = largos de {p.long_of}</div>
      </td>
      <td className={clsx('num px-3 py-2.5 text-right font-medium', (p.spec_net_pct ?? 0) >= 0 ? 'text-up' : 'text-down')}>
        {p.spec_net_pct == null ? DASH : `${fmtSigned(p.spec_net_pct, 1)} %`}
      </td>
      <td className="num px-3 py-2.5 text-right text-ink-2">{pp(p.change_1w)}</td>
      <td className="num px-3 py-2.5 text-right text-ink-2">{pp(p.change_13w)}</td>
      <td className="px-3 py-2.5">
        <div className="flex items-center gap-2">
          <div className="relative h-1.5 w-24 rounded-full bg-surface-3" title={`Mín. ${fmtNum(p.low, 1)} % · máx. ${fmtNum(p.high, 1)} % en ${p.reports} informes`}>
            {p.percentile != null && (
              <div className="absolute top-1/2 h-3 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" style={{ left: `${p.percentile}%` }} />
            )}
          </div>
          <span className="num w-8 text-right text-[12px] text-ink-2">{p.percentile == null ? DASH : fmtNum(p.percentile, 0)}</span>
          {zone && <Pill tone={zone.tone}>{zone.label}</Pill>}
        </div>
      </td>
      <td className="num px-3 py-2.5 text-right text-ink-2">{p.comm_net_short_pct == null ? DASH : `${fmtSigned(p.comm_net_short_pct, 1)} %`}</td>
      <td className="px-4 py-1.5 text-right">
        <Sparkline values={p.history.map((h) => h.value)} width={96} height={26} />
      </td>
    </tr>
  )
}

/** Posicionamiento COT de los especuladores en futuros de divisas y la cesta del dólar. */
export function FxPositioningCard() {
  const q = useFxPositioning()
  const d = q.data
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          Posicionamiento COT: divisas y Tesoro
          <InfoTip text="Informe semanal de la CFTC (futuros). Especuladores = no comerciales (fondos), en % del interés abierto. Un extremo (percentil ≥ 90 o ≤ 10 en 3 años) indica una apuesta saturada: es contexto, no una señal de giro por sí sola. Cada informe cuenta desde el día siguiente a su publicación." />
        </span>
      }
      subtitle={d ? `Informe vigente desde el ${fmtDate(d.as_of)} · percentil en ${d.lookback_reports} informes (3 años)` : ' '}
      bodyClassName="px-0 pb-1 pt-2"
    >
      {q.error ? (
        <div className="px-4 pb-3">
          <ErrorState error={q.error} />
        </div>
      ) : !d ? (
        <div className="px-4 pb-3">
          <Skeleton className="h-[300px]" />
        </div>
      ) : (
        <>
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[860px] text-[13px]">
              <thead>
                <tr className="text-[11px] text-ink-3">
                  <th className="px-4 py-2 text-left font-medium">Contrato</th>
                  <th className="px-3 py-2 text-right font-medium">Especuladores netos</th>
                  <th className="px-3 py-2 text-right font-medium">1 semana</th>
                  <th className="px-3 py-2 text-right font-medium">13 semanas</th>
                  <th className="px-3 py-2 text-left font-medium">Percentil 3 años</th>
                  <th className="px-3 py-2 text-right font-medium" title="Comerciales (coberturistas) netos cortos, % del interés abierto">
                    Comerciales cortos
                  </th>
                  <th className="px-4 py-2 text-right font-medium">3 años</th>
                </tr>
              </thead>
              <tbody>
                {d.basket && <PositionRow p={d.basket} strong />}
                {d.rows.map((p) => (
                  <PositionRow key={p.code} p={p} />
                ))}
                {d.treasury_rows.length > 0 && (
                  <tr className="border-t border-line-strong">
                    <td colSpan={7} className="px-4 pb-1.5 pt-4 text-[11px] text-ink-3">
                      <span className="font-medium text-ink-2">Futuros del Tesoro.</span> En este informe los especuladores incluyen la pata corta del
                      basis trade de los fondos apalancados: su neto corto es estructural. Léelo por percentil y cambios, no por el signo.
                    </td>
                  </tr>
                )}
                {d.treasury_rows.map((p) => (
                  <PositionRow key={p.code} p={p} />
                ))}
              </tbody>
            </table>
          </div>
          <Warnings items={d.warnings} className="mx-4 my-3" />
        </>
      )}
    </Card>
  )
}
