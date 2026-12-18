import { useMemo } from 'react'
import { Link } from 'react-router'
import { assetTypeLabel, tone } from '../../lib/format'
import { hasSymbolPage, symbolPath } from '../../lib/symbolNav'
import type { Balance, Goal, Wealth } from '../../lib/wealth'
import { TimeChart, type PaneSpec } from '../charts/TimeChart'
import { Card, Stat } from '../ui'
import { goalName, money, num, pct, signedMoney, signedPct, unitsText } from './WealthShared'

const emphasis = (v: string | number | null) => {
  const t = tone(num(v))
  return t === 'flat' ? undefined : t
}

function KeyName({ value }: { value: string }) {
  if (value === 'CASH') return 'Efectivo'
  if (value.startsWith('CASH@')) return 'Efectivo · ' + value.slice(5)
  if (value.includes('@') && hasSymbolPage(value))
    return (
      <Link className="hover:text-accent" to={symbolPath(value)}>
        {value}
      </Link>
    )
  return assetTypeLabel(value)
}

export function Figures({ book, balance, global }: { book: Wealth; balance: Balance; global: boolean }) {
  const { currency, benchmark } = book.settings
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <Stat
        label={global ? 'Patrimonio' : 'Valor de la subcartera'}
        value={<span className="num text-lg">{money(balance.total, currency)}</span>}
        sub={global ? undefined : pct(balance.weight_pct) + ' del patrimonio'}
      />
      <Stat label="Efectivo" value={<span className="num text-lg">{money(balance.cash, currency)}</span>} />
      <Stat
        label="Resultado"
        value={<span className="num text-lg">{signedMoney(balance.profit, currency)}</span>}
        emphasis={emphasis(balance.profit)}
        sub={'Aportación neta ' + money(balance.net_flow, currency)}
      />
      <Stat
        label="Rentabilidad"
        value={<span className="num text-lg">{signedPct(balance.return_pct)}</span>}
        emphasis={emphasis(balance.return_pct)}
        sub={global && benchmark ? benchmark + ' · precio ' + signedPct(book.benchmark_return_pct) : undefined}
      />
      <Stat label="Caída máxima" value={<span className="num text-lg">{pct(balance.drawdown_pct)}</span>} />
      <Stat label="Volatilidad anualizada" value={<span className="num text-lg">{pct(balance.volatility_pct)}</span>} />
    </div>
  )
}

export function Evolution({
  history,
  currency,
  rangeKey,
}: {
  history: Balance['history']
  currency: string
  rangeKey: string
}) {
  const panes = useMemo<PaneSpec[]>(
    () => [
      {
        stretch: 2,
        series: [
          {
            type: 'line',
            id: 'total',
            label: 'Valor',
            color: 'var(--s1)',
            data: history.map((h) => ({ time: h.day, value: num(h.total) })),
            format: (v) => money(v, currency),
          },
        ],
      },
      {
        series: [
          {
            type: 'line',
            id: 'return',
            label: 'Rentabilidad',
            color: 'var(--s2)',
            data: history.map((h) => ({ time: h.day, value: h.return_pct })),
            format: signedPct,
          },
        ],
      },
    ],
    [history, currency],
  )
  return (
    <Card
      title="Evolución"
      subtitle="El valor incluye aportaciones y retiradas. La rentabilidad descuenta esos movimientos."
    >
      {history.length > 1 ? (
        <TimeChart panes={panes} height={320} rangeKey={rangeKey} />
      ) : (
        <p className="text-xs text-ink-3">La evolución aparecerá cuando haya al menos dos cierres valorados.</p>
      )}
    </Card>
  )
}

function Breakdown({
  title,
  subtitle,
  rows,
  currency,
}: {
  title: string
  subtitle?: string
  rows: Balance['classes']
  currency: string
}) {
  return (
    <Card title={title} subtitle={subtitle} className="min-w-0">
      {rows.length ? (
        <div className="scroll-thin max-h-80 overflow-auto">
          <table className="pf-table">
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Valor</th>
                <th scope="col">Peso</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>
                    <KeyName value={r.key} />
                  </td>
                  <td>{money(r.value, currency)}</td>
                  <td>{pct(r.weight_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-ink-3">Sin datos.</p>
      )}
    </Card>
  )
}

export function Exposure({
  balance,
  goals,
  currency,
  global,
}: {
  balance: Balance
  goals: Goal[]
  currency: string
  global: boolean
}) {
  return (
    <>
      <Card
        title={global ? 'Exposición consolidada' : 'Posiciones'}
        subtitle={
          global ? 'Cada activo suma todas las subcarteras. El origen muestra las unidades de cada una.' : undefined
        }
      >
        {balance.positions.length ? (
          <div className="overflow-x-auto">
            <table className="pf-table">
              <thead>
                <tr>
                  <th scope="col">Activo</th>
                  <th scope="col">Unidades</th>
                  <th scope="col">Cotiza en</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Peso</th>
                  {global && <th scope="col">Origen</th>}
                </tr>
              </thead>
              <tbody>
                {balance.positions.map((p) => (
                  <tr key={p.key}>
                    <td>
                      <KeyName value={p.key} />
                    </td>
                    <td>{unitsText(p.units)}</td>
                    <td>{p.currency ?? '—'}</td>
                    <td>{money(p.value, currency)}</td>
                    <td>{pct(p.weight_pct)}</td>
                    {global && (
                      <td>
                        {Object.entries(p.sources).map(([id, units]) => (
                          <div key={id}>
                            {goalName(goals, id)} · {unitsText(units)}
                          </div>
                        ))}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-ink-3">Sin posiciones. Todo el valor está en efectivo.</p>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Breakdown title="Clases de activo" rows={balance.classes} currency={currency} />
        <Breakdown
          title="Divisas de cotización"
          subtitle="No equivale a la exposición económica."
          rows={balance.currencies}
          currency={currency}
        />
        <Breakdown
          title="Componentes"
          subtitle="Un nivel de desglose de fondos."
          rows={balance.components}
          currency={currency}
        />
        <Breakdown
          title="País del instrumento"
          subtitle="Según la ficha del activo directo."
          rows={balance.countries}
          currency={currency}
        />
        <Breakdown
          title="Sector"
          subtitle="Según la ficha del activo directo."
          rows={balance.sectors}
          currency={currency}
        />
      </div>
    </>
  )
}
