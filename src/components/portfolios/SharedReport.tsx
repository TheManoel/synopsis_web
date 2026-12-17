import { useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { DASH, fmtDate, fmtFullDateTime, fmtLevel, fmtNum, fmtPct, fmtSigned } from '../../lib/format'
import type { Decision, Fill, Session, SharedRun } from '../../lib/sharedRuns'
import { symbolPath } from '../../lib/symbolNav'
import { TimeChart, type PaneSpec } from '../charts/TimeChart'
import { Card, Pill, Segmented, Stat, Warnings } from '../ui'
import '../../pages/portfolios.css'

const share = (v: number) => fmtNum(v, 1) + ' %'
const amount = (v: number) => fmtNum(v, 2)
const signColor = (v: number | undefined) => (!v ? '' : v > 0 ? 'text-up' : 'text-down')

const ACTIONS: Record<string, string> = {
  entrar: 'Entrada',
  salir: 'Salida',
  revisar: 'Revisión',
  objetivo: 'Objetivo',
}
const REASONS: Record<string, string> = {
  aprobada: 'Dentro de los límites',
  'máximo de posiciones': 'Máximo de posiciones',
  'límite por activo': 'Límite por activo',
  'capital disponible': 'Capital disponible',
}
const FILLS: Record<string, string> = {
  ejecutada: 'Ejecutada',
  'cruce interno': 'Cruce interno',
  'caja insuficiente en apertura': 'Reducida por caja insuficiente en apertura',
}

function SymbolLink({ id }: { id: string }) {
  return (
    <Link className="font-medium hover:text-accent" target="_blank" rel="noreferrer" to={symbolPath(id)}>
      {id}
    </Link>
  )
}

function Section({ title, empty, children }: { title: string; empty: string | false; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <h4 className="text-xs font-semibold text-ink">{title}</h4>
      {empty ? (
        <p className="mt-2 text-xs text-ink-3">{empty}</p>
      ) : (
        <div className="scroll-thin max-h-96 overflow-auto">{children}</div>
      )}
    </section>
  )
}

function Heading({ run }: { run: SharedRun }) {
  const { plan, currency, start, as_of } = run.spec
  const { sessions } = run.account
  return (
    <Card
      title={plan.name}
      subtitle={`${fmtDate(sessions[0].day)} – ${fmtDate(sessions[sessions.length - 1].day)} · ${fmtNum(sessions.length, 0)} sesiones · capital inicial ${amount(sessions[0].capital)} ${currency}`}
      actions={
        <Pill tone="accent">{run.spec.snapshot?.mode === 'observed' ? 'Seguimiento' : 'Cuenta compartida'}</Pill>
      }
    >
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2">
        <span>
          Dividendos {amount(run.account.dividends)} {currency}
        </span>
        <span>
          Intereses {amount(run.account.interest)} {currency}
        </span>
        <span>Máximo por activo {fmtNum(Number(plan.max_asset_pct), 2)} %</span>
        <span>Máximo {plan.max_positions} posiciones</span>
        <span>
          {plan.review_sessions ? `Revisión cada ${plan.review_sessions} sesiones` : 'Sin revisión periódica'}
        </span>
        <span>{fmtNum(plan.cost_bps, 1)} pb de coste por lado</span>
      </div>
      <details className="mt-3 text-xs text-ink-2">
        <summary className="cursor-pointer text-accent">Origen del informe</summary>
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
          <dt className="text-ink-3">Generado</dt>
          <dd>{fmtFullDateTime(run.generated_at)}</dd>
          <dt className="text-ink-3">Periodo solicitado</dt>
          <dd>
            {fmtDate(start)} – {fmtDate(as_of)}
          </dd>
          <dt className="text-ink-3">Metodología</dt>
          <dd className="break-words">{run.methodology}</dd>
          <dt className="text-ink-3">Informe</dt>
          <dd className="num break-all">{run.id}</dd>
          <dt className="text-ink-3">Huella de los datos</dt>
          <dd className="num break-all">{run.inputs_sha256}</dd>
        </dl>
      </details>
    </Card>
  )
}

function Summary({ run }: { run: SharedRun }) {
  const { path, sessions, costs, turnover_pct } = run.account
  const { currency } = run.spec
  const last = sessions[sessions.length - 1]
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat
        label={'Patrimonio final ' + currency}
        value={amount(last.capital)}
        sub={'Al cierre del ' + fmtDate(last.day)}
      />
      <Stat
        label="Rentabilidad total"
        value={fmtPct(path.total_return_pct)}
        sub={'Anual (CAGR) ' + fmtPct(path.cagr_pct)}
        hint="Rentabilidad encadenada neta de costes. Se excluyen aportaciones y retiradas."
      />
      <Stat
        label="Caída máxima"
        value={fmtPct(path.max_drawdown_pct)}
        sub={
          !path.trough
            ? 'Sin caídas en el periodo'
            : path.recovery
              ? 'Recuperada el ' + fmtDate(path.recovery)
              : 'Sin recuperar al final del periodo'
        }
        hint="La mayor caída del patrimonio al cierre desde un máximo previo."
      />
      <Stat
        label="Sharpe"
        value={fmtNum(path.sharpe, 2)}
        hint="Media entre desviación de la rentabilidad diaria, anualizada y sin tipo libre de riesgo."
      />
      <Stat
        label="Exposición media"
        value={share(path.exposure_pct)}
        sub={'Última sesión ' + share(last.exposure_pct)}
        hint="Parte del patrimonio invertida al cierre."
      />
      <Stat label={'Caja final ' + currency} value={amount(last.cash)} />
      <Stat
        label="Rotación acumulada"
        value={share(turnover_pct)}
        hint="A una cara: la mitad de lo negociado en cada sesión sobre el patrimonio del cierre anterior, sumada en todo el periodo. Los cruces internos no cuentan."
      />
      <Stat
        label={'Costes ' + currency}
        value={amount(costs)}
        hint="Suma de los costes de todas las órdenes externas. Ya están descontados del patrimonio."
      />
    </div>
  )
}

function Strategies({ run }: { run: SharedRun }) {
  const { plan, currency } = run.spec
  const { contributions, path } = run.account
  const active = plan.assignments.filter((a) => a.active).sort((a, b) => a.priority - b.priority)
  const inactive = plan.assignments.filter((a) => !a.active)
  const comparisons = new Map(run.comparisons.map((c) => [c.assignment, c]))
  const missing = active.filter((a) => !comparisons.has(a.name))
  return (
    <Card
      title="Aportación de cada estrategia"
      subtitle={`El plan completo rinde ${fmtPct(path.total_return_pct)} en el periodo.`}
    >
      {missing.length > 0 && (
        <Warnings className="mb-3" items={['Sin comparación para ' + missing.map((a) => a.name).join(', ') + '.']} />
      )}
      {active.length ? (
        <div className="scroll-thin overflow-x-auto">
          <table className="pf-table">
            <thead>
              <tr>
                <th>Estrategia</th>
                <th>Prioridad</th>
                <th>Presupuesto</th>
                <th>Contribución {currency}</th>
                <th>Aislada</th>
                <th>Plan sin ella</th>
                <th>Diferencia pp</th>
              </tr>
            </thead>
            <tbody>
              {active.map((a) => {
                const strategy = run.strategies[a.version]
                const c = comparisons.get(a.name)
                const contribution = contributions[a.name]
                return (
                  <tr key={a.name}>
                    <td>
                      <span className="font-medium">{a.name}</span>
                      <div className="mt-1 max-w-72 whitespace-normal text-[11px] text-ink-3">
                        {strategy
                          ? `${strategy.name} · ${strategy.ranking ? 'Ranking' : strategy.binding ? strategy.binding.label || strategy.binding.strategy_id : 'Asignación fija'}`
                          : `Versión ${a.version.slice(0, 8)} sin definición en el informe`}
                      </div>
                    </td>
                    <td>{a.priority}</td>
                    <td>{fmtNum(Number(a.budget_pct), 2)} %</td>
                    <td className={signColor(contribution)}>{fmtSigned(contribution)}</td>
                    <td>{fmtPct(c?.standalone_pct)}</td>
                    <td>{fmtPct(c?.without_pct)}</td>
                    <td className={signColor(c?.difference_pp)}>{fmtSigned(c?.difference_pp)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-ink-3">El plan no tiene estrategias activas.</p>
      )}
      <ul className="mt-3 space-y-1 text-xs leading-relaxed text-ink-3">
        <li>
          <strong className="font-medium text-ink-2">Contribución.</strong> Resultado de lo que ejecutó dentro de la
          cuenta, neto de costes.
        </li>
        <li>
          <strong className="font-medium text-ink-2">Aislada.</strong> La estrategia sola, con todo el capital y sin los
          límites comunes del plan.
        </li>
        <li>
          <strong className="font-medium text-ink-2">Diferencia.</strong> Plan completo menos el plan repetido sin ella,
          con su presupuesto en caja. Las diferencias no se suman entre sí.
        </li>
      </ul>
      {inactive.length > 0 && (
        <p className="mt-2 text-xs text-ink-3">Inactivas en este plan: {inactive.map((a) => a.name).join(', ')}.</p>
      )}
    </Card>
  )
}

type Scale = 'linear' | 'log'

function AccountChart({ run, day, onPick }: { run: SharedRun; day: string; onPick: (day: string) => void }) {
  const [scale, setScale] = useState<Scale>('linear')
  const { sessions, path } = run.account
  const { currency } = run.spec
  const data = useMemo(
    () => ({
      capital: sessions.map((s) => ({ time: s.day, value: s.capital })),
      drawdown: sessions.map((s, i) => ({ time: s.day, value: path.drawdown[i] ?? null })),
      exposure: sessions.map((s) => ({ time: s.day, value: s.exposure_pct })),
    }),
    [sessions, path],
  )
  const panes = useMemo<PaneSpec[]>(
    () => [
      {
        logScale: scale === 'log',
        stretch: 2.2,
        series: [
          {
            type: 'line',
            id: 'capital',
            label: 'Patrimonio ' + currency,
            data: data.capital,
            color: 'var(--s1)',
            format: amount,
            markers: [{ time: day, position: 'aboveBar', shape: 'arrowDown', color: 'var(--accent)' }],
          },
        ],
      },
      {
        levels: [{ value: 0 }],
        series: [
          {
            type: 'line',
            id: 'drawdown',
            label: 'Caída',
            data: data.drawdown,
            color: 'var(--down)',
            width: 1,
            format: (v) => fmtPct(v, 1),
          },
        ],
      },
      {
        series: [
          {
            type: 'line',
            id: 'exposure',
            label: 'Exposición',
            data: data.exposure,
            color: 'var(--s2)',
            width: 1,
            format: share,
          },
        ],
      },
    ],
    [data, day, scale, currency],
  )
  const milestones = [
    { label: 'Máximo previo', day: path.peak },
    { label: 'Suelo', day: path.trough },
    { label: 'Recuperación', day: path.recovery },
  ]
  return (
    <Card
      title="Patrimonio, caída y exposición"
      subtitle="Valores al cierre, netos de costes. Pulsa una fecha del gráfico para abrirla en el diario."
      actions={
        <Segmented
          size="sm"
          label="Escala"
          value={scale}
          onChange={setScale}
          options={[
            { value: 'linear', label: 'Lineal' },
            { value: 'log', label: 'Log' },
          ]}
        />
      }
    >
      {path.trough && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-2">
          Caída máxima
          {milestones.map(
            (m) =>
              m.day && (
                <button
                  key={m.label}
                  type="button"
                  className="pf-button"
                  aria-pressed={m.day === day}
                  onClick={() => m.day && onPick(m.day)}
                >
                  {m.label} · {fmtDate(m.day)}
                </button>
              ),
          )}
        </div>
      )}
      <TimeChart panes={panes} height={460} rangeKey={run.id} onPick={onPick} />
    </Card>
  )
}

function Verdict({ decision: d }: { decision: Decision }) {
  if (d.reason === 'aprobada') return <Pill tone="up">Aprobada</Pill>
  return d.approved ? <Pill tone="warn">Recortada</Pill> : <Pill tone="down">Rechazada</Pill>
}

/** What happened to a decision at the next open, or that it is still waiting for one. */
function outcome(d: Decision, next: Session | undefined): string {
  if (!d.approved && !d.current) return 'Sin orden'
  if (!next) return 'Pendiente'
  const fill = next.fills.find((f) => f.assignment === d.assignment && f.key === d.key)
  return fill ? (FILLS[fill.reason] ?? fill.reason) : 'Sin cambios'
}

function Signals({
  session,
  next,
  currency,
  observed,
}: {
  session: Session
  next: Session | undefined
  currency: string
  observed: boolean
}) {
  return (
    <Section title="Señales al cierre" empty={!session.decisions.length && 'Ninguna estrategia propuso cambios.'}>
      <table className="pf-table">
        <thead>
          <tr>
            <th>Activo</th>
            <th>Estrategia</th>
            <th>Señal</th>
            <th>Mantenido {currency}</th>
            <th>Solicitado {currency}</th>
            <th>Aprobado {currency}</th>
            <th>Decisión</th>
            <th>Motivo</th>
            <th>{observed ? 'Estado' : next ? 'Apertura del ' + fmtDate(next.day) : 'Apertura siguiente'}</th>
          </tr>
        </thead>
        <tbody>
          {session.decisions.map((d) => (
            <tr key={d.assignment + '|' + d.key}>
              <td>
                <SymbolLink id={d.key} />
              </td>
              <td>{d.assignment}</td>
              <td>{ACTIONS[d.action] ?? d.action}</td>
              <td>{amount(d.current)}</td>
              <td>{amount(d.requested)}</td>
              <td className="font-medium text-ink">{amount(d.approved)}</td>
              <td>
                <Verdict decision={d} />
              </td>
              <td>{REASONS[d.reason] ?? d.reason}</td>
              <td>{observed ? 'Propuesta' : outcome(d, next)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}

function movement(f: Fill): string {
  if (!f.units) return 'Sin ejecutar'
  if (f.reason === 'cruce interno') return f.units > 0 ? 'Recibe' : 'Cede'
  return f.units > 0 ? 'Compra' : 'Venta'
}

function Trades({ session, currency, observed }: { session: Session; currency: string; observed: boolean }) {
  return (
    <>
      <Section
        title={observed ? 'Operaciones confirmadas' : 'Órdenes netas en la apertura'}
        empty={!session.orders.length && 'Sin órdenes externas.'}
      >
        <table className="pf-table">
          <thead>
            <tr>
              <th>Activo</th>
              <th>Orden</th>
              <th>Unidades</th>
              <th>Precio {currency}</th>
              <th>Coste {currency}</th>
              <th>Señal del</th>
            </tr>
          </thead>
          <tbody>
            {session.orders.map((o, i) => (
              <tr key={i}>
                <td>
                  <SymbolLink id={o.key} />
                </td>
                <td>{o.units > 0 ? 'Compra' : 'Venta'}</td>
                <td>{fmtSigned(o.units, 4)}</td>
                <td>{fmtLevel(o.price)}</td>
                <td>{amount(o.cost)}</td>
                <td>{o.signal_date ? fmtDate(o.signal_date) : DASH}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Ejecución por estrategia" empty={!session.fills.length && 'Sin ejecuciones.'}>
        <table className="pf-table">
          <thead>
            <tr>
              <th>Activo</th>
              <th>Estrategia</th>
              <th>Movimiento</th>
              <th>Unidades</th>
              <th>Coste {currency}</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {session.fills.map((f, i) => (
              <tr key={i}>
                <td>
                  <SymbolLink id={f.key} />
                </td>
                <td>{f.assignment}</td>
                <td>{movement(f)}</td>
                <td>{fmtSigned(f.units, 4)}</td>
                <td>{amount(f.cost)}</td>
                <td className={f.reason === 'caja insuficiente en apertura' ? 'text-warn' : ''}>
                  {FILLS[f.reason] ?? f.reason}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  )
}

function Positions({ session, currency }: { session: Session; currency: string }) {
  return (
    <Section title="Posiciones al cierre" empty={!session.positions.length && 'Todo el patrimonio está en caja.'}>
      <table className="pf-table">
        <thead>
          <tr>
            <th>Activo</th>
            <th>Estrategia</th>
            <th>Unidades</th>
            <th>Valor {currency}</th>
          </tr>
        </thead>
        <tbody>
          {session.positions.map((p) => (
            <tr key={p.assignment + '|' + p.key}>
              <td>
                <SymbolLink id={p.key} />
              </td>
              <td>{p.assignment}</td>
              <td>{fmtNum(p.units, 4)}</td>
              <td className="font-medium text-ink">{amount(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}

/** Which sessions the arrows stop at. */
type Stop = 'all' | 'signals' | 'limited' | 'fills'
const STOPS: Record<Stop, { label: string; match: (s: Session) => boolean }> = {
  all: { label: 'Todas', match: () => true },
  signals: { label: 'Con señales', match: (s: Session) => s.decisions.length > 0 },
  limited: {
    label: 'Con recortes o rechazos',
    match: (s: Session) => s.decisions.some((d) => d.reason !== 'aprobada'),
  },
  fills: { label: 'Con ejecuciones', match: (s: Session) => s.fills.length > 0 },
}
const STOP_OPTIONS = (Object.keys(STOPS) as Stop[]).map((value) => ({ value, label: STOPS[value].label }))

function Journal({
  run,
  day,
  index,
  onPick,
}: {
  run: SharedRun
  /** What the date box holds: it may not be a session. */
  day: string
  index: number
  onPick: (day: string) => void
}) {
  const [stop, setStop] = useState<Stop>('all')
  const { sessions } = run.account
  const { currency } = run.spec
  const session = sessions[index]
  const next = sessions.at(index + 1)
  const path = run.account.path
  const { match } = STOPS[stop]
  const earlier = sessions.findLast((s, i) => i < index && match(s))
  const later = sessions.find((s, i) => i > index && match(s))
  const observed = run.spec.snapshot?.mode === 'observed'
  const pending = !observed && !next && session.decisions.some((d) => outcome(d, next) === 'Pendiente')
  return (
    <Card
      title="Diario de la cuenta"
      subtitle={
        observed
          ? 'Movimientos declarados y propuestas independientes al cierre.'
          : 'Las señales se deciden al cierre y se ejecutan en la apertura de la sesión siguiente.'
      }
    >
      <div className="flex flex-wrap items-end gap-3 text-xs text-ink-2">
        <label>
          Sesión
          <input
            className="pf-input mt-1 block"
            type="date"
            min={sessions[0].day}
            max={sessions[sessions.length - 1].day}
            value={day}
            onChange={(e) => onPick(e.target.value)}
          />
        </label>
        <div className="flex gap-1">
          <button
            type="button"
            className="pf-button"
            disabled={!earlier}
            onClick={() => earlier && onPick(earlier.day)}
          >
            <ChevronLeft size={14} aria-hidden /> Anterior
          </button>
          <button type="button" className="pf-button" disabled={!later} onClick={() => later && onPick(later.day)}>
            Siguiente <ChevronRight size={14} aria-hidden />
          </button>
        </div>
        <div className="max-w-full overflow-x-auto">
          <Segmented label="Sesiones que recorrer" value={stop} options={STOP_OPTIONS} onChange={setStop} />
        </div>
      </div>
      {day !== session.day && (
        <p role="status" className="mt-2 text-xs text-warn">
          {day ? `El ${fmtDate(day)} no es una sesión del informe.` : 'Sin fecha elegida.'} Se muestra el{' '}
          {fmtDate(session.day)}.
        </p>
      )}

      <div className="num my-4 flex flex-wrap gap-x-6 gap-y-2 border-y border-line py-3 text-xs text-ink-2">
        <span className="font-semibold text-ink">{fmtDate(session.day)}</span>
        <span>
          Patrimonio <strong className="text-ink">{amount(session.capital)}</strong> {currency}
        </span>
        <span>
          Flujo <strong className="text-ink">{amount(session.flow)}</strong> {currency} · Dividendos{' '}
          <strong className="text-ink">{amount(session.dividends)}</strong> {currency} · Intereses{' '}
          <strong className="text-ink">{amount(session.interest)}</strong> {currency} · Caja{' '}
          <strong className="text-ink">{amount(session.cash)}</strong> {currency}
        </span>
        <span>
          Exposición <strong className="text-ink">{share(session.exposure_pct)}</strong>
        </span>
        <span>
          Caída desde máximo <strong className="text-ink">{fmtPct(path.drawdown[index])}</strong>
        </span>
      </div>

      {pending && (
        <Warnings
          className="mb-4"
          items={[
            'Última sesión del informe. Sus señales quedan pendientes de la apertura siguiente y no afectan al resultado.',
          ]}
        />
      )}
      <div className="space-y-6">
        <div className="grid gap-6 xl:grid-cols-2">
          <Trades session={session} currency={currency} observed={observed} />
        </div>
        <Positions session={session} currency={currency} />
        <Signals session={session} next={next} currency={currency} observed={observed} />
      </div>
    </Card>
  )
}

function Years({ run }: { run: SharedRun }) {
  return (
    <Card title="Año a año" subtitle="El primer y el último año pueden ser parciales.">
      <div className="scroll-thin max-h-96 overflow-auto">
        <table className="pf-table">
          <thead>
            <tr>
              <th>Año</th>
              <th>Rentabilidad</th>
              <th>Caída máxima</th>
            </tr>
          </thead>
          <tbody>
            {run.account.path.annual.toReversed().map(([year, result, fall]) => (
              <tr key={year}>
                <td>{year}</td>
                <td className={signColor(result)}>{fmtPct(result)}</td>
                <td>{fall ? fmtPct(fall) : DASH}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Report({ run }: { run: SharedRun }) {
  const { sessions } = run.account
  const [day, setDay] = useState(sessions[sessions.length - 1].day)
  // A holiday opens the last session before it, whose close was still standing.
  const index = Math.max(
    0,
    sessions.findLastIndex((s) => s.day <= day),
  )
  return (
    <div className="min-w-0 space-y-4">
      <Heading run={run} />
      <Warnings items={run.warnings} />
      <Summary run={run} />
      {run.account.proposals.length > 0 && (
        <Card
          title="Objetivo al último cierre"
          subtitle={`Importes en ${run.spec.currency} antes de costes. Diferencias teóricas frente a las posiciones. Con órdenes pendientes, concilia primero las unidades. No se envían órdenes.`}
        >
          <div className="overflow-auto scroll-thin max-h-80">
            <table className="pf-table">
              <thead>
                <tr>
                  <th>Activo</th>
                  <th>Posición</th>
                  <th>Objetivo</th>
                  <th>Diferencia</th>
                  <th>Uds. pendientes</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {run.account.proposals.map((p) => (
                  <tr key={p.key}>
                    <td>
                      <SymbolLink id={p.key} />
                    </td>
                    <td>{amount(p.current)}</td>
                    <td>{amount(p.target)}</td>
                    <td>{fmtSigned(p.adjustment, 2)}</td>
                    <td>{fmtSigned(p.pending_units, 4)}</td>
                    <td>{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {run.spec.snapshot ? (
        <Card
          title="Resultado por participación"
          subtitle={`Importes netos en ${run.spec.currency}. El interés del efectivo se presenta por separado.`}
        >
          <div className="flex flex-wrap gap-6 text-xs">
            {Object.entries(run.account.contributions).map(([name, value]) => (
              <span key={name}>
                {name} <strong className="num">{amount(value)}</strong>
              </span>
            ))}
          </div>
        </Card>
      ) : (
        <Strategies run={run} />
      )}
      {sessions.length > 1 && <AccountChart run={run} day={sessions[index].day} onPick={setDay} />}
      <Journal run={run} day={day} index={index} onPick={setDay} />
      <Years run={run} />
    </div>
  )
}

/** Backtest of a plan over one shared account. Every figure comes from the core. */
export function SharedReport({ run }: { run: SharedRun }) {
  return <Report key={run.id} run={run} />
}
