import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { fmtNum, fmtSigned } from '../../lib/format'
import {
  portfolios,
  reportUrl,
  type PortfolioRun,
  type Exposure,
  type Overview,
  type Portfolio,
} from '../../lib/portfolios'
import { symbolPath } from '../../lib/symbolNav'
import { Card, ErrorState, Pill, Segmented, Warnings } from '../ui'

const number = (v: string | null, decimals = 2) => (v == null ? '—' : fmtNum(Number(v), decimals))
const pct = (v: string | null) => (v == null ? '—' : number(v) + ' %')
const regime: Record<string, string> = {
  all: 'Todos',
  rising: 'Fuerte',
  falling: 'Débil',
  flat: 'Lateral',
  unknown: 'Sin dato',
  match: 'Se cumple',
  other: 'No se cumple',
}

function SymbolLink({ id }: { id: string }) {
  if (!id.includes('@') || id.startsWith('CASH@') || id.startsWith('Resto de ')) return <>{id}</>
  return (
    <Link className="font-medium hover:text-accent" target="_blank" rel="noreferrer" to={symbolPath(id)}>
      {id}
    </Link>
  )
}

function ExposureTable({ rows, detail, currency }: { rows: Exposure[]; detail: boolean; currency: string }) {
  const [filter, setFilter] = useState('')
  const [all, setAll] = useState(false)
  const filtered = rows.filter((r) => r.key.toLowerCase().includes(filter.toLowerCase()))
  return (
    <>
      {detail && (
        <input
          className="pf-input mb-3 w-full"
          aria-label="Filtrar componentes"
          placeholder="Filtrar por símbolo o plaza…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      <div className="overflow-auto scroll-thin">
        <table className="pf-table">
          <thead>
            <tr>
              <th>Instrumento</th>
              <th>Actual %</th>
              <th>Objetivo %</th>
              <th>Actual {currency}</th>
              <th>Objetivo {currency}</th>
              {!detail && <th>Ajuste {currency}</th>}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, all ? undefined : 15).map((row) => (
              <tr key={row.key}>
                <td>
                  <SymbolLink id={row.key} />
                  <div className="mt-1 max-w-56 whitespace-normal text-[11px] text-ink-3">
                    {row.sources.map(([k, w]) => k + ' ' + pct(w)).join(' · ')}
                  </div>
                </td>
                <td>{number(row.actual_pct)}</td>
                <td className="font-semibold text-ink">{number(row.target_pct)}</td>
                <td>{number(row.actual_value)}</td>
                <td>{number(row.target_value)}</td>
                {!detail && <td>{row.adjustment === null ? '—' : fmtSigned(Number(row.adjustment))}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!filtered.length && <p className="py-4 text-xs text-ink-3">Sin coincidencias.</p>}
      {filtered.length > 15 && (
        <button className="pf-button mt-3" onClick={() => setAll(!all)}>
          {all ? 'Ver primeros 15' : 'Ver los ' + filtered.length + ' instrumentos'}
        </button>
      )}
    </>
  )
}

function Evidence({ book, index }: { book: Portfolio; index: number }) {
  const [horizon, setHorizon] = useState(63)
  const [item, setItem] = useState(0)
  const [start, setStart] = useState('')
  const client = useQueryClient()
  const plan = book.plans[index]
  const spec = { plan, currency: book.currency, as_of: book.as_of, start: start || null, horizon }
  const latest = useQuery({
    queryKey: ['portfolio-latest', spec],
    queryFn: () => portfolios.latest(spec),
    staleTime: 0,
    retry: false,
  })
  const id = latest.data?.id
  const report = useQuery({
    queryKey: ['portfolio-run', id],
    queryFn: () => portfolios.report(id!),
    enabled: !!id,
    staleTime: Infinity,
  })
  const run = useMutation({
    mutationFn: portfolios.execute,
    onSuccess: (r, input) => {
      client.setQueryData(['portfolio-latest', input], r.header)
      client.setQueryData(['portfolio-run', r.header.id], r)
      void client.invalidateQueries({ queryKey: ['portfolio-strategies'] })
    },
  })
  const current =
    run.variables?.plan === plan &&
    run.variables.as_of === book.as_of &&
    run.variables.currency === book.currency &&
    run.variables.horizon === horizon &&
    run.variables.start === (start || null)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Pill tone="warn">Exploratorio · precios</Pill>
        <Link to="/strategy-lab/carteras" className="text-xs text-accent" target="_blank" rel="noreferrer">
          Historial de backtests ↗
        </Link>
      </div>
      <div className="flex flex-wrap items-end gap-3 text-xs text-ink-2">
        <label>
          Desde · opcional
          <input
            className="pf-input mt-1 block"
            type="date"
            max={book.as_of}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          Ventana de análisis
          <div className="mt-1">
            <Segmented
              label="Sesiones"
              value={horizon}
              onChange={setHorizon}
              options={[21, 63, 126, 252].map((value) => ({ value, label: value + ' ses.' }))}
            />
          </div>
        </label>
      </div>
      <p className="text-xs leading-relaxed text-ink-2">
        Hasta {book.as_of} · Máximo 2.520 sesiones de SPY.{' '}
        {(plan.review_sessions ?? 63) === 0
          ? 'Sin rebalanceo.'
          : 'Restauración de pesos cada ' + (plan.review_sessions ?? 63) + ' sesiones.'}{' '}
        El informe guarda las reglas y los resultados de esta versión del plan, sin tus posiciones reales.
      </p>
      <button className="pf-button pf-primary" disabled={run.isPending} onClick={() => run.mutate(spec)}>
        {run.isPending ? 'Ejecutando…' : 'Ejecutar y guardar backtest'}
      </button>
      {current && run.error && <ErrorState error={run.error} />}
      {latest.error && <ErrorState error={latest.error} />}
      {report.error && <ErrorState error={report.error} />}
      {report.isLoading && <p className="text-xs">Abriendo la evidencia archivada…</p>}
      {report.data && (
        <>
          <Link
            className="pf-button ml-2"
            target="_blank"
            rel="noreferrer"
            to={reportUrl(report.data.header.id) + (item ? '?cesta=' + item : '')}
          >
            Abrir informe completo ↗
          </Link>
          <p className="num text-xs text-ink-3">
            Informe archivado el {new Date(report.data.header.generated_at).toLocaleString('es-ES')} ·{' '}
            {report.data.header.id.slice(0, 8)} · {report.data.header.start} → {report.data.header.end}
          </p>
          <EvidenceTable run={report.data} selected={item} onSelect={setItem} />
        </>
      )}
    </div>
  )
}

export function EvidenceTable({
  run,
  selected,
  onSelect,
}: {
  run: PortfolioRun
  selected: number
  onSelect: (n: number) => void
}) {
  const [group, setGroup] = useState('groups')
  const d = run.result.study
  const i = d.names[selected] ? selected : 0
  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-ink-2">
        Rentabilidad de la misma curva en ventanas de {run.header.horizon} sesiones frente a 60 % SPY y 40 % IEF en{' '}
        {run.strategy.currency}. Escenario medido al cierre anterior al inicio del periodo.
      </p>
      <Warnings items={d.warnings} />
      <div className="rounded-xl border border-line bg-surface-2 p-3 text-xs leading-relaxed text-ink-2">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <strong className="text-ink">Escenario del oro · {d.current.day}</strong>
          <Pill>{regime[d.current.joint]}</Pill>
        </div>
        <p>Dólar débil, IEF al alza en 63 sesiones y crudo WTI dentro de ±5 % en 21 sesiones.</p>
        <p className="num mt-1 text-ink">
          Dólar {regime[d.current.dollar].toLowerCase()} · IEF {fmtSigned(d.current.bonds_pct, 2, '%')} · WTI{' '}
          {fmtSigned(d.current.oil_pct, 2, '%')}
        </p>
      </div>
      <Segmented
        label="Agrupar resultados"
        value={group}
        onChange={setGroup}
        options={[
          { value: 'groups', label: 'Por dólar' },
          { value: 'joint', label: 'Por escenario del oro' },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="pf-input max-w-full"
          value={i}
          aria-label="Estrategia estudiada"
          onChange={(e) => onSelect(Number(e.target.value))}
        >
          {d.names.map((name, j) => (
            <option key={j} value={j}>
              {name}
            </option>
          ))}
        </select>
        <span className="text-xs text-ink-3">
          {d.windows.length} de {d.possible} ventanas
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="pf-table">
          <thead>
            <tr>
              <th>{group === 'joint' ? 'Escenario' : 'Dólar previo'}</th>
              <th>Casos</th>
              <th>Media</th>
              <th>60/40</th>
              <th>Exceso pp</th>
              <th>Peor tramo</th>
            </tr>
          </thead>
          <tbody>
            {(group === 'joint' ? d.joint : d.groups).map((g) => (
              <tr key={g.state}>
                <td>{regime[g.state]}</td>
                <td>{g.n}</td>
                <td>{pct(g.averages_pct[i])}</td>
                <td>{pct(g.reference_pct)}</td>
                <td className={Number(g.excess_pct[i]) < 0 ? 'text-down' : 'text-up'}>
                  {fmtSigned(Number(g.excess_pct[i]))}
                </td>
                <td>{pct(g.worst_pct[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer">Ver periodos y resultados</summary>
        <div className="max-h-80 overflow-auto">
          <table className="pf-table">
            <thead>
              <tr>
                <th>Periodo</th>
                <th>Fecha del escenario</th>
                <th>Dólar</th>
                <th>IEF 63</th>
                <th>WTI 21</th>
                <th>Escenario</th>
                <th>Resultado</th>
                <th>60/40</th>
              </tr>
            </thead>
            <tbody>
              {d.windows.map((w) => (
                <tr key={w.start}>
                  <td>
                    {w.start} → {w.end}
                  </td>
                  <td>{w.scenario.day ?? '—'}</td>
                  <td>{regime[w.scenario.dollar]}</td>
                  <td>{fmtSigned(w.scenario.bonds_pct, 2, '%')}</td>
                  <td>{fmtSigned(w.scenario.oil_pct, 2, '%')}</td>
                  <td>{regime[w.scenario.joint]}</td>
                  <td>{pct(w.returns_pct[i])}</td>
                  <td>{pct(w.reference_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className="text-xs leading-relaxed text-ink-3">
        Precios sin dividendos ni intereses. Composición elegida retrospectivamente, sin validación fuera de
        muestra. Pocos episodios o un exceso positivo no acreditan una tesis.
      </p>
    </div>
  )
}
export function Results({ book, index, data }: { book: Portfolio; index: number; data: Overview }) {
  const [tab, setTab] = useState('positions')
  const plan = data.plans[index]
  const detail = tab === 'components'
  return (
    <Card title="Exposición consolidada" subtitle={'Plan ' + plan.name + ' · ' + book.currency}>
      <div className="mb-4 overflow-x-auto pb-1">
        <Segmented
          label="Análisis"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'positions', label: 'Instrumentos' },
            { value: 'classes', label: 'Clases' },
            { value: 'components', label: 'Componentes' },
            { value: 'study', label: 'Evidencia' },
            { value: 'data', label: 'Cobertura' },
          ]}
        />
      </div>
      {tab !== 'study' && book.plans[index].baskets.some((b) => b.active && b.strategy) && (
        <p className="mb-3 text-xs leading-relaxed text-ink-2">
          Los objetivos representan los presupuestos asignados a cada activo. Consulta en Evidencia la exposición
          simulada al aplicar las señales.
        </p>
      )}
      {tab === 'classes' ? (
        <>
          <p className="mb-2 text-xs text-ink-3">
            Clasificación por mandato del vehículo. Los fondos sin una clase verificada se muestran por separado.
          </p>
          <ExposureTable rows={plan.classes} detail currency={book.currency} />
        </>
      ) : tab === 'study' ? (
        <Evidence key={index} book={book} index={index} />
      ) : tab === 'data' ? (
        <div className="overflow-auto">
          <table className="pf-table">
            <thead>
              <tr>
                <th>Activo</th>
                <th>Divisa</th>
                <th>Desde</th>
                <th>Hasta</th>
                <th>Cierres</th>
                <th>Unidad {book.currency}</th>
                <th>Composición</th>
                <th>Conocida</th>
                <th>Desglosado</th>
              </tr>
            </thead>
            <tbody>
              {data.coverage.map((c) => (
                <tr key={c.key}>
                  <td title={c.name}>{c.key}</td>
                  <td>{c.currency}</td>
                  <td>{c.first ?? '—'}</td>
                  <td>{c.last ?? '—'}</td>
                  <td>{c.count}</td>
                  <td>{number(c.unit_value, 4)}</td>
                  <td>{c.holdings_date ?? '—'}</td>
                  <td>{c.observed ?? '—'}</td>
                  <td>{pct(c.covered_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {detail ? (
            <p className="mb-3 text-xs leading-relaxed text-ink-3">
              Se sustituye cada fondo con composición conocida por sus posiciones identificadas, a un nivel. El
              resto queda separado. Sin desglose, se mantiene el vehículo. Se agrega por símbolo y plaza.
            </p>
          ) : (
            <div className="mb-4">
              <div className="flex h-3 overflow-hidden rounded-full bg-surface-2">
                {plan.instruments.map((r, j) => (
                  <div
                    key={r.key}
                    title={r.key + ' ' + pct(r.target_pct)}
                    style={{ width: r.target_pct + '%', background: 'var(--s' + ((j % 8) + 1) + ')' }}
                  />
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                {plan.instruments.map(
                  (r, j) =>
                    Number(r.target_pct) > 0 && (
                      <div key={r.key} className="flex items-center gap-1.5">
                        <i
                          className="size-2 rounded-full"
                          style={{ background: 'var(--s' + ((j % 8) + 1) + ')' }}
                        />
                        {r.key.split('@')[0]} <span className="num text-ink-2">{pct(r.target_pct)}</span>
                      </div>
                    ),
                )}
              </div>
            </div>
          )}
          <ExposureTable
            key={tab}
            rows={detail ? plan.components : plan.instruments}
            detail={detail}
            currency={book.currency}
          />
          {!detail && (
            <p className="mt-3 text-xs text-ink-3">
              El ajuste es la diferencia entre el capital objetivo y el valor actual de cada línea, antes de costes.
              Los importes se expresan en {book.currency}.
            </p>
          )}
        </>
      )}
    </Card>
  )
}
