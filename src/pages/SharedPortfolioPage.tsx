import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { Play, Copy } from 'lucide-react'
import { Card, ErrorState, Pill, Skeleton, Warnings } from '../components/ui'
import { AccountEditor } from '../components/portfolios/AccountEditor'
import { SharedEditor } from '../components/portfolios/SharedEditor'
import { SharedReport } from '../components/portfolios/SharedReport'
import { emptyPlan } from '../lib/sharedPlans'
import type { SharedRequest, SharedRun } from '../lib/sharedRuns'
import { get, post } from '../lib/api'
import './portfolios.css'

type RunHeader = Pick<SharedRun, 'id' | 'generated_at' | 'methodology' | 'spec'>
const path = '/portfolios/shared/runs'
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
function defaults(): SharedRequest {
  return {
    plan: emptyPlan(),
    snapshot: null,
    currency: 'USD',
    capital: 100000,
    start: '2020-01-02',
    as_of: today(),
    cash_rate_pct: 0,
    distributions: false,
    calendar: 'strict',
  }
}

export function SharedPortfolioPage() {
  const { runId } = useParams()
  const navigate = useNavigate()
  const cache = useQueryClient()
  const [spec, setSpec] = useState<SharedRequest>(defaults)
  const observed = spec.snapshot?.mode === 'observed'
  const history = useQuery({
    queryKey: ['shared-runs'],
    queryFn: () => get<{ runs: RunHeader[]; warnings: string[] }>(path),
    staleTime: 0,
  })
  const report = useQuery({
    queryKey: ['shared-run', runId],
    queryFn: () => get<SharedRun>(path + '/' + encodeURIComponent(runId!)),
    enabled: !!runId,
    staleTime: Infinity,
  })
  const simulate = useMutation({
    mutationFn: (s: SharedRequest) =>
      post<SharedRun>(path, s.snapshot ? { ...s, capital: 0 } : s),
    onSuccess: (run) => {
      cache.setQueryData(['shared-run', run.id], run)
      void cache.invalidateQueries({ queryKey: ['shared-runs'] })
      navigate('/portfolio/' + run.id)
    },
  })
  const patch = (change: Partial<SharedRequest>) => {
    simulate.reset()
    setSpec((prev) => ({ ...prev, ...change }))
  }
  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold tracking-tight">Portfolio</h1>
            <Pill>{runId ? 'Informe archivado' : 'Capital compartido'}</Pill>
          </div>
          <p className="mt-1 text-xs text-ink-3">Estrategias, asignación y riesgo en una cuenta común</p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-accent">
          <Link to="/strategy-lab">Strategy Lab</Link>
          <Link to="/carteras">Posiciones y planes clásicos</Link>
          <Link to="/strategy-lab/carteras">Informes clásicos</Link>
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="pf-button" aria-pressed={!runId} onClick={() => navigate('/portfolio')}>
          Editar plan
        </button>
        <select
          className="pf-input min-w-0 max-w-full text-xs"
          aria-label="Informes archivados"
          value={runId ?? ''}
          onChange={(e) => navigate('/portfolio/' + e.target.value)}
        >
          <option value="">Informes archivados…</option>
          {history.data?.runs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.spec.plan.name} · {r.spec.start} – {r.spec.as_of} · {r.spec.currency} · {r.id.slice(0, 8)}
            </option>
          ))}
        </select>
        {runId && report.data && (
          <button
            type="button"
            className="pf-button"
            onClick={() => {
              patch(report.data.spec)
              navigate('/portfolio')
            }}
          >
            <Copy size={14} /> Usar esta configuración
          </button>
        )}
      </div>
      {history.error && <ErrorState error={history.error} />}
      {history.data && <Warnings items={history.data.warnings} />}
      {runId ? (
        report.error ? (
          <ErrorState error={report.error} />
        ) : report.data ? (
          <SharedReport key={runId} run={report.data} />
        ) : (
          <Skeleton className="h-80" />
        )
      ) : (
        <fieldset
          className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_350px]"
          disabled={simulate.isPending}
        >
          <div className="min-w-0 space-y-4">
            <AccountEditor
              value={spec.snapshot}
              plan={spec.plan}
              start={spec.start}
              currency={spec.currency}
              onChange={(snapshot) => patch({ snapshot })}
            />
            <SharedEditor plan={spec.plan} onChange={(plan) => patch({ plan })} />
          </div>
          <Card
            className="xl:sticky xl:top-4"
            title={observed ? 'Seguimiento de cuenta' : 'Backtest conjunto'}
            subtitle="Cada ejecución guarda un informe independiente."
          >
            <div className="grid grid-cols-2 gap-3 text-xs text-ink-2">
              <label>
                {spec.snapshot ? 'Capital según foto' : 'Capital inicial'}
                <input
                  disabled={!!spec.snapshot}
                  placeholder={spec.snapshot ? 'Ver foto' : undefined}
                  className="pf-input mt-1 w-full"
                  type="number"
                  step="any"
                  min="0"
                  value={!spec.snapshot && Number.isFinite(spec.capital) ? spec.capital : ''}
                  onChange={(e) => patch({ capital: e.target.valueAsNumber })}
                />
              </label>
              <label>
                Moneda base
                <select
                  className="pf-input mt-1 w-full"
                  disabled={!!spec.snapshot}
                  value={spec.currency}
                  onChange={(e) => patch({ currency: e.target.value as SharedRequest['currency'] })}
                >
                  <option>USD</option>
                  <option>EUR</option>
                </select>
              </label>
              <label>
                Desde
                <input
                  type="date"
                  className="pf-input mt-1 w-full"
                  value={spec.start}
                  max={spec.as_of}
                  onChange={(e) => patch({ start: e.target.value })}
                />
              </label>
              <label>
                Hasta
                <input
                  type="date"
                  className="pf-input mt-1 w-full"
                  value={spec.as_of}
                  max={today()}
                  onChange={(e) => patch({ as_of: e.target.value })}
                />
              </label>
              <label>
                Interés anual (%)
                <input
                  className="pf-input mt-1 w-full"
                  type="number"
                  step="any"
                  min="0"
                  max="100"
                  value={Number.isFinite(spec.cash_rate_pct) ? spec.cash_rate_pct : ''}
                  onChange={(e) => patch({ cash_rate_pct: e.target.valueAsNumber })}
                />
              </label>
              <label>
                Calendario
                <select
                  className="pf-input mt-1 w-full"
                  value={spec.calendar}
                  onChange={(e) => patch({ calendar: e.target.value as SharedRequest['calendar'] })}
                >
                  <option value="strict">Estricto</option>
                  <option value="common">Sesiones comunes</option>
                </select>
              </label>
              <label className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={spec.distributions}
                  onChange={(e) => patch({ distributions: e.target.checked })}
                />{' '}
                Abonar dividendos registrados en caja
              </label>
              <p className="col-span-2 leading-relaxed text-ink-3">
                {observed
                  ? 'Solo se contabilizan ejecuciones declaradas. Revisa las propuestas y órdenes pendientes en el informe.'
                  : 'Las reglas se evalúan al cierre y las órdenes se ejecutan en la apertura siguiente. La revisión restaura los pesos. Con 0 se omite la revisión periódica.'}
              </p>
              <button
                type="button"
                className="pf-button pf-primary col-span-2 justify-center"
                disabled={!spec.plan.assignments.some((a) => a.active)}
                onClick={() => simulate.mutate(spec)}
              >
                <Play size={14} />
                {simulate.isPending
                  ? 'Procesando…'
                  : observed
                    ? 'Valorar y guardar seguimiento'
                    : 'Ejecutar y guardar backtest'}
              </button>
              {simulate.error && (
                <div className="col-span-2">
                  <ErrorState error={simulate.error} />
                </div>
              )}
            </div>
          </Card>
        </fieldset>
      )}
    </div>
  )
}
