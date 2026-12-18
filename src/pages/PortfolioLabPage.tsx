import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { portfolios, reportUrl, type PortfolioRun, type AllocationStrategy } from '../lib/portfolios'
import { symbolPath } from '../lib/symbolNav'
import { fmtDate, fmtNum } from '../lib/format'
import { BacktestResults, Comparison, EquityCard, YearsCard } from '../components/strategy/BacktestResults'
import { EvidenceTable } from '../components/portfolios/Results'
import { Card, ErrorState, PageHeader, Pill, Skeleton, Warnings } from '../components/ui'
import './portfolios.css'

function Definition({ strategy }: { strategy: AllocationStrategy }) {
  const { plan } = strategy
  return (
    <div className="space-y-3">
      <p className="text-xs text-ink-2">
        {strategy.currency} ·{' '}
        {plan.review_sessions
          ? 'Revisión cada ' + plan.review_sessions + ' sesiones de SPY'
          : 'Pesos iniciales sin revisión'}{' '}
        · {plan.cost_bps} pb por lado en operaciones de reglas
      </p>
      {plan.baskets.map((b) => (
        <div key={b.name} className="border-t border-line pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">
              {b.name} · {b.weight_pct} %
            </span>
            <Pill tone={b.active ? 'accent' : 'neutral'}>
              {!b.active ? 'Inactiva' : (b.strategy?.label ?? 'Asignación fija')}
            </Pill>
          </div>
          <p className="my-1 text-ink-2">{b.thesis}</p>
          <p className="num text-ink-3">
            {b.targets.map((t) => t.key + ' · ' + t.weight_pct + ' %').join('   /   ')}
          </p>
          {b.strategy && (
            <details className="mt-2">
              <summary className="cursor-pointer text-accent">
                {b.strategy.strategy_id} · Parámetros y reglas fijadas
              </summary>
              <pre className="mt-2 max-h-60 overflow-auto rounded-lg bg-surface-2 p-3">
                {JSON.stringify(b.strategy, null, 2)}
              </pre>
            </details>
          )}
        </div>
      ))}
      {!plan.baskets.some((b) => b.active) && <p className="text-xs">Solo efectivo.</p>}
      <p className="text-xs text-ink-3">El presupuesto sin asignar permanece en la moneda base.</p>
    </div>
  )
}

function Library() {
  const q = useQuery({ queryKey: ['portfolio-strategies'], queryFn: portfolios.strategies, staleTime: 0 })
  if (q.error) return <ErrorState error={q.error} />
  if (!q.data) return <Skeleton className="h-72" />
  return (
    <Card
      title="Informes anteriores de cartera"
      subtitle="Archivo de solo lectura. Los planes se editan y se simulan en Portfolio."
    >
      <Warnings items={q.data.warnings} />
      {!q.data.runs.length && <p className="text-xs">No hay informes anteriores.</p>}
      {q.data.runs.map((r) => (
        <Link
          className="flex flex-wrap justify-between gap-3 border-t border-line py-3 text-xs hover:text-accent"
          key={r.id}
          to={reportUrl(r.id)}
        >
          <span>
            {q.data.strategies.find((s) => s.id === r.strategy_id)?.plan.name} · {fmtDate(r.start)} –{' '}
            {fmtDate(r.end)}
          </span>
          <span>{new Date(r.generated_at).toLocaleString('es-ES')} · Abrir informe →</span>
        </Link>
      ))}
    </Card>
  )
}

function InstrumentDetail({ leg }: { leg: PortfolioRun['instruments'][number] }) {
  const entries = new Map(leg.report.trades.map((t) => [t.signal_date, t.entry_date]))
  const states: Record<string, string> = {
    taken: 'Ejecutada',
    in_position: 'Omitida por posición abierta',
    unfilled: 'Sin sesión para ejecutar',
  }
  return (
    <div className="space-y-3">
      <div className="text-sm text-ink-2">
        {leg.basket} ·{' '}
        <Link to={symbolPath(leg.report.instrument_key)} className="text-accent" target="_blank" rel="noreferrer">
          {leg.report.instrument_key} ↗
        </Link>
        <p>Resultado individual de Strategy Lab en la moneda del instrumento, antes de ponderar y convertir.</p>
      </div>
      <details className="card p-3 text-xs">
        <summary className="cursor-pointer text-accent">
          Señales y fechas de ejecución · {leg.signals.length} de entrada y {leg.exit_signals.length} salidas
          ejecutadas
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="max-h-64 overflow-auto">
            <table className="pf-table">
              <thead>
                <tr>
                  <th>Señal de entrada</th>
                  <th>Estado</th>
                  <th>Ejecución</th>
                </tr>
              </thead>
              <tbody>
                {leg.signals.map(([day, status]) => (
                  <tr key={day}>
                    <td>{day}</td>
                    <td>{states[status] ?? status}</td>
                    <td>{entries.get(day) ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="max-h-64 overflow-auto">
            <table className="pf-table">
              <thead>
                <tr>
                  <th>Señal de salida</th>
                  <th>Ejecución</th>
                </tr>
              </thead>
              <tbody>
                {leg.exit_signals.map(([day, fill]) => (
                  <tr key={day}>
                    <td>{day}</td>
                    <td>{fill}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
      <BacktestResults r={leg.report} stale={false} />
    </div>
  )
}

function Report({ run }: { run: PortfolioRun }) {
  const [search, setSearch] = useSearchParams()
  const requested = Number(search.get('cesta'))
  const index = run.result.paths[requested] ? requested : 0
  const [fixed, setFixed] = useState(false)
  const [leg, setLeg] = useState(0)
  const { header: h, result: r, strategy: s } = run
  function select(index: number) {
    setSearch(index ? { cesta: String(index) } : {}, { replace: true, preventScrollReset: true })
    setLeg(0)
  }
  const visible = (name: string) => index === 0 || r.study.names[index] === name
  const legs = run.instruments.filter((l) => visible(l.basket))
  const path = r.paths[index]
  const alternative = fixed ? r.passive[index] : null
  const control = alternative?.path ?? r.benchmark
  const reference = alternative ? 'Sin señales' : '60/40'
  const report = {
    strategy_label: r.study.names[index],
    strategy: path,
    benchmark: control,
    benchmark_label: alternative ? 'Misma asignación sin señales' : '60 % SPY · 40 % IEF',
    years: alternative?.years ?? r.years[index],
    series: {
      dates: r.dates,
      equity: path.equity,
      drawdown: path.drawdown,
      benchmark_equity: control.equity,
      benchmark_drawdown: control.drawdown,
    },
  }
  return (
    <div className="min-w-0 space-y-4">
      <PageHeader
        eyebrow="Strategy Lab · Backtest de cartera"
        title={s.plan.name}
        subtitle={
          fmtDate(h.start) +
          ' – ' +
          fmtDate(h.end) +
          ' · ' +
          fmtNum(r.dates.length, 0) +
          ' valoraciones · ' +
          s.currency
        }
      >
        <Pill tone="accent">Archivado · {h.id.slice(0, 8)}</Pill>
      </PageHeader>
      <Card
        title="Ejecución"
        subtitle={
          new Date(h.generated_at).toLocaleString('es-ES') +
          ' · ' +
          run.methodology +
          ' · Motor ' +
          run.engine_version
        }
      >
        <div className="flex flex-wrap gap-4 text-xs text-accent">
          <a href="#curva">Capital y caídas</a>
          <a href="#evidencia">Evidencia</a>
          <a href="#operaciones">Señales y operaciones</a>
        </div>
        <details className="mt-3 text-xs">
          <summary className="mb-3 cursor-pointer">Ver definición, parámetros y fechas de revisión</summary>
          <Definition strategy={s} />
          <div className="mt-3 space-y-1 break-all text-ink-3">
            <p>
              Periodo solicitado · {h.requested_start ?? 'Últimas 2.520 sesiones'} → {h.as_of}
            </p>
            <p>Backtest · {h.id}</p>
            <p>Estrategia · {s.id}</p>
            <p>Huella de series · {run.prices_sha256}</p>
            <p>Revisiones · {r.reviews.join(' · ') || 'Ninguna'}</p>
          </div>
        </details>
        <p className="mt-3 text-xs leading-relaxed text-ink-2">
          El plan empieza con sus presupuestos objetivo. Los pesos fluctúan entre revisiones.{' '}
          {run.instruments.length > 0 && (
            <>
              Cada instrumento con reglas parte en liquidez en su propia divisa. Se evalúan las señales al cierre y
              se ejecutan en la apertura siguiente con un coste de {fmtNum(s.plan.cost_bps ?? 5)} pb por lado.{' '}
            </>
          )}
          La referencia restaura el 60/40 en las mismas fechas. Sin dividendos, intereses ni costes de revisión.
        </p>
      </Card>
      <Warnings items={r.study.warnings} />
      <div id="curva" className="flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">Resultados en {s.currency}</h2>
        <select
          aria-label="Curva de capital"
          className="pf-input max-w-full"
          value={index}
          onChange={(e) => select(Number(e.target.value))}
        >
          {r.study.names.map((name, i) => (
            <option value={i} key={i}>
              {name}
            </option>
          ))}
        </select>
        {r.passive[index] && (
          <label className="text-sm text-ink-2">
            Comparar con
            <select
              className="pf-input ml-2 max-w-full"
              value={fixed ? 'fixed' : '60/40'}
              onChange={(e) => setFixed(e.target.value === 'fixed')}
            >
              <option value="60/40">60 % SPY · 40 % IEF</option>
              <option value="fixed">Mismos activos sin señales</option>
            </select>
          </label>
        )}
      </div>
      {alternative && (
        <p className="text-xs text-ink-2">
          La segunda curva mantiene los mismos activos, pesos iniciales, moneda y revisiones. Permite medir el
          efecto conjunto de las señales, el tiempo en liquidez y los costes de las operaciones.
        </p>
      )}
      <Comparison r={report} reference={reference} />
      <EquityCard r={report} reference={reference} />
      <div className="grid gap-4 lg:grid-cols-2">
        <YearsCard r={report} reference={reference} />
        <Card title="Mayor caída desde máximos" subtitle={report.strategy_label}>
          <p className="num text-2xl font-semibold text-down">{fmtNum(path.max_drawdown_pct)} %</p>
          {path.peak ? (
            <div className="mt-4 space-y-3 text-sm text-ink-2">
              <p>Máximo previo · {path.peak}</p>
              <p>Mínimo · {path.trough}</p>
              <p>Recuperación · {path.recovery ?? 'Pendiente al cierre'}</p>
            </div>
          ) : (
            <p className="text-sm">Sin caída en el periodo.</p>
          )}
          <p className="mt-4 text-xs text-ink-3">
            Las fechas se refieren a los cierres comunes disponibles. Los días sin valoración pueden ocultar caídas
            intraperiodo.
          </p>
        </Card>
      </div>
      <section id="evidencia">
        <Card title="Evidencia por escenario frente al 60/40">
          <EvidenceTable run={run} selected={index} onSelect={select} />
        </Card>
      </section>
      <section id="operaciones" className="space-y-3">
        <h2 className="font-semibold">Señales y operaciones de las cestas</h2>
        {s.plan.baskets
          .filter((b) => visible(b.name) && b.active && !b.strategy)
          .map((b) => (
            <Card key={b.name} title={b.name + ' · Asignación fija'}>
              <p className="text-xs text-ink-2">
                Asignación inicial el {h.start}. {r.reviews.length} revisiones de pesos. Sin reglas de entrada o
                salida.
              </p>
            </Card>
          ))}
        {!!legs.length && (
          <>
            <select
              className="pf-input max-w-full"
              aria-label="Backtest por instrumento"
              value={leg}
              onChange={(e) => setLeg(Number(e.target.value))}
            >
              {legs.map((l, i) => (
                <option key={i} value={i}>
                  {l.basket} · {l.report.instrument_key} · {l.report.strategy_label}
                </option>
              ))}
            </select>
            <InstrumentDetail key={index + '-' + leg} leg={legs[leg]} />
          </>
        )}
      </section>
    </div>
  )
}

function Archived({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['portfolio-run', id],
    queryFn: () => portfolios.report(id),
    staleTime: Infinity,
  })
  return q.error ? (
    <ErrorState error={q.error} />
  ) : q.data ? (
    <Report run={q.data} />
  ) : (
    <Skeleton className="h-72" />
  )
}

export function PortfolioLabPage() {
  const { runId } = useParams()
  return (
    <div className="space-y-4">
      <Link
        className="inline-flex items-center gap-2 text-sm text-accent"
        to={runId ? '/strategy-lab/carteras' : '/portfolio'}
      >
        <ArrowLeft size={14} />
        {runId ? 'Archivo anterior' : 'Portfolio'}
      </Link>
      {runId ? <Archived key={runId} id={runId} /> : <Library />}
    </div>
  )
}
