import { type ReactNode, useMemo, useState } from 'react'
import { useRatesMacro } from '../../lib/api'
import { DASH, fmtDate, fmtMonth, fmtNum, fmtSigned } from '../../lib/format'
import type { LinePoint, RatesMacro } from '../../lib/types'
import { TimeChart, type PaneSpec } from '../charts/TimeChart'
import { Card, ErrorState, InfoTip, Segmented, Skeleton, Warnings } from '../ui'

const RANGES = [
  { value: 252, label: '1A' },
  { value: 1260, label: '5A' },
  { value: 2520, label: '10A' },
  { value: 6300, label: 'Todo' },
]

const pts = (l: LinePoint[]) => l.map((p) => ({ time: p.time, value: p.value }))
const pct = (v: number) => `${fmtNum(v, 2)} %`
const bp = (v: number) => `${fmtNum(v, 0)} pb`

function useMacro() {
  const [bars, setBars] = useState(1260)
  const q = useRatesMacro(bars)
  const range = <Segmented size="sm" label="Ventana" value={bars} options={RANGES} onChange={setBars} />
  return { q, bars, range }
}

function Body({ q, height, children }: { q: ReturnType<typeof useRatesMacro>; height: number; children: (d: RatesMacro) => ReactNode }) {
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <Skeleton className="h-[300px] w-full" />
  return <div className={q.isPlaceholderData ? 'is-stale' : undefined} style={{ minHeight: height }}>{children(q.data)}</div>
}

function Delta({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <dt className="text-ink-3">{label}</dt>
      <dd className={`num mt-0.5 font-medium ${value == null ? 'text-ink-3' : value > 0 ? 'text-up' : value < 0 ? 'text-down' : 'text-ink'}`}>
        {value == null ? DASH : `${fmtSigned(value, 0)} pb`}
      </dd>
    </div>
  )
}

/** 10 años nominal = tipo real + breakeven: qué mueve los tipos. */
export function DecompositionCard() {
  const { q, bars, range } = useMacro()
  const panes = useMemo<PaneSpec[]>(() => {
    const d = q.data
    if (!d) return []
    return [
      {
        series: [
          { type: 'line', id: 'nom', label: 'Nominal 10A', color: 'var(--s1)', width: 2, format: pct, data: pts(d.nominal_10y) },
          { type: 'line', id: 'real', label: 'Real 10A (TIPS)', color: 'var(--s2)', width: 2, format: pct, data: pts(d.real_10y) },
          { type: 'line', id: 'be', label: 'Breakeven 10A', color: 'var(--s3)', width: 2, format: pct, data: pts(d.breakeven_10y) },
        ],
      },
    ]
  }, [q.data])
  const dec = q.data?.decomposition
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          Qué mueve el 10 años
          <InfoTip text="Rentabilidad nominal = tipo real (lo que paga el TIPS) + breakeven (inflación esperada). Si el 10 años sube por el tipo real, el mercado endurece las condiciones (más crecimiento o una Fed más dura); si sube por el breakeven, teme más inflación." />
        </span>
      }
      subtitle={dec?.as_of ? `${dec.reading} Datos a ${fmtDate(dec.as_of)}.` : ' '}
      actions={range}
    >
      <Body q={q} height={300}>
        {() => (
          <>
            <TimeChart panes={panes} height={260} rangeKey={`dec|${bars}`} />
            <dl className="mt-3 grid grid-cols-3 gap-4 border-t border-line pt-3 text-xs">
              <Delta label="Nominal · 3 meses" value={dec?.d_nominal ?? null} />
              <Delta label="Real · 3 meses" value={dec?.d_real ?? null} />
              <Delta label="Breakeven · 3 meses" value={dec?.d_breakeven ?? null} />
            </dl>
          </>
        )}
      </Body>
    </Card>
  )
}

/** Breakevens a 5 y 10 años y el 5y5y frente a su rango anclado. */
export function ExpectationsCard() {
  const { q, bars, range } = useMacro()
  const panes = useMemo<PaneSpec[]>(() => {
    const d = q.data
    if (!d) return []
    return [
      {
        levels: [
          { value: d.anchor_high, label: '', dashed: true, color: 'var(--warn)' },
          { value: d.anchor_low, label: '', dashed: true, color: 'var(--accent)' },
        ],
        series: [
          { type: 'line', id: '5y5y', label: '5y5y', color: 'var(--s1)', width: 2, format: pct, data: pts(d.inflation_5y5y) },
          { type: 'line', id: 'be5', label: 'Breakeven 5A', color: 'var(--s2)', width: 2, format: pct, data: pts(d.breakeven_5y) },
          { type: 'line', id: 'be10', label: 'Breakeven 10A', color: 'var(--s3)', width: 2, format: pct, data: pts(d.breakeven_10y) },
        ],
      },
    ]
  }, [q.data])
  const d = q.data
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          Inflación esperada
          <InfoTip text="Breakeven = nominal − TIPS del mismo plazo: la inflación media que descuenta el mercado. El 5y5y es la inflación media entre dentro de 5 y de 10 años: el ancla de largo plazo que vigila la Fed. Entre las líneas discontinuas se considera anclada." />
        </span>
      }
      subtitle={d ? `Rango anclado del 5y5y: ${fmtNum(d.anchor_low, 1)}–${fmtNum(d.anchor_high, 1)} % (breakevens sobre el IPC)` : ' '}
      actions={range}
    >
      <Body q={q} height={260}>{() => <TimeChart panes={panes} height={260} rangeKey={`exp|${bars}`} />}</Body>
    </Card>
  )
}

/** IPC y PCE: tasas interanuales, ritmo reciente y el objetivo de la Fed. */
export function RealizedInflationCard() {
  const q = useRatesMacro(1260)
  const panes = useMemo<PaneSpec[]>(() => {
    const d = q.data
    if (!d) return []
    return [
      {
        stretch: 2,
        levels: [{ value: d.fed_target, label: 'Objetivo', dashed: true, color: 'var(--warn)' }],
        series: [
          { type: 'line', id: 'core_pce', label: 'PCE subyacente', color: 'var(--s1)', width: 2, format: pct, data: pts(d.core_pce_yoy) },
          { type: 'line', id: 'core_cpi', label: 'IPC subyacente', color: 'var(--s2)', width: 2, format: pct, data: pts(d.core_cpi_yoy) },
          { type: 'line', id: 'cpi', label: 'IPC general', color: 'var(--s3)', width: 1, format: pct, data: pts(d.cpi_yoy) },
          { type: 'line', id: 'core_3m', label: 'IPC sub. anualizado 3 m', color: 'var(--s4)', width: 1, dashed: true, format: pct, data: pts(d.core_cpi_3m) },
        ],
      },
      {
        title: 'Tipo efectivo de la Fed',
        series: [{ type: 'line', id: 'ff', label: 'Fed funds', color: 'var(--ink-2)', width: 2, step: true, format: pct, data: pts(d.fed_funds) }],
      },
    ]
  }, [q.data])
  const d = q.data
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          Inflación realizada y política monetaria
          <InfoTip text="Tasas interanuales mensuales, cada una en el mes al que se refiere (se publican ~45 días después el IPC y ~60 el PCE). La línea discontinua es el ritmo de los últimos 3 meses anualizado: si va por encima del interanual, la inflación se acelera. El tipo real de la Fed es el tipo efectivo menos el PCE subyacente: positivo = política restrictiva." />
        </span>
      }
      subtitle={
        d
          ? `Tipo real de la Fed: ${d.real_policy_rate == null ? DASH : `${fmtSigned(d.real_policy_rate, 2)} pp`} (Fed funds ${d.fed_funds_last == null ? DASH : pct(d.fed_funds_last)} − PCE sub. ${d.core_pce_last == null ? DASH : pct(d.core_pce_last)} de ${fmtMonth(d.core_pce_month)})`
          : ' '
      }
    >
      <Body q={q} height={320}>
        {(data) => (
          <>
            <TimeChart panes={panes} height={320} rangeKey="infl" />
            <Warnings items={data.warnings} className="mt-3" />
          </>
        )}
      </Body>
    </Card>
  )
}

/** Spreads OAS de crédito y condiciones financieras (NFCI). */
export function CreditConditionsCard() {
  const q = useRatesMacro(1260)
  const panes = useMemo<PaneSpec[]>(() => {
    const d = q.data
    if (!d) return []
    return [
      {
        title: 'Spread OAS (pb)',
        stretch: 2,
        series: [
          { type: 'line', id: 'hy', label: 'High yield', color: 'var(--s1)', width: 2, format: bp, data: pts(d.hy_oas) },
          { type: 'line', id: 'ig', label: 'Grado de inversión', color: 'var(--s2)', width: 2, format: bp, data: pts(d.ig_oas) },
        ],
      },
      {
        title: 'NFCI (0 = media; positivo = más duras)',
        levels: [{ value: 0, label: '' }],
        series: [{ type: 'line', id: 'nfci', label: 'NFCI', color: 'var(--s3)', width: 2, format: (v: number) => fmtSigned(v, 2), data: pts(d.nfci) }],
      },
    ]
  }, [q.data])
  return (
    <Card
      title={
        <span className="flex items-center gap-1.5">
          Crédito y condiciones financieras
          <InfoTip text="OAS (ICE BofA): prima sobre el Tesoro que cobra el mercado por el riesgo de impago; FRED solo publica los últimos 3 años. NFCI (Fed de Chicago): 105 medidas de riesgo, crédito y apalancamiento; se revisa cada semana, así que el pasado es el de la última revisión." />
        </span>
      }
      subtitle="Una prima de crédito que se amplía y unas condiciones que se endurecen suelen ir por delante de la aversión al riesgo"
    >
      <Body q={q} height={320}>{() => <TimeChart panes={panes} height={320} rangeKey="credit" />}</Body>
    </Card>
  )
}
