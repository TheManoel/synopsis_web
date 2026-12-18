import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { Plus, Settings2 } from 'lucide-react'
import { fmtDate } from '../../lib/format'
import { sharedLibraryKey, sharedPlans, type SharedPlan } from '../../lib/sharedPlans'
import { wealth, wealthKey, type Goal, type Movement, type Wealth } from '../../lib/wealth'
import { Card, ErrorState, Skeleton, Warnings } from '../ui'
import { Evolution, Exposure, Figures } from './WealthBalance'
import { GoalForm, MovementForm, SettingsForm } from './WealthForms'
import { GoalDetail, GoalsTable } from './WealthGoals'
import { SavingsForm, SavingsSummary } from './WealthSavings'
import { Journal } from './WealthJournal'
import { goalName, pct } from './WealthShared'
import '../../pages/portfolios.css'

type OnPlan = (goal: Goal, plan: SharedPlan, book: Wealth, planId: string) => void
type Panel =
  | { form: 'savings' }
  | { form: 'settings' }
  | { form: 'goal'; goal: Goal | null }
  | { form: 'movement'; kind: Movement['kind'] }

function Limits({ book }: { book: Wealth }) {
  const { max_asset_pct, max_invested_pct } = book.settings
  const limit = (v: string | null) => (v == null ? 'Sin umbral' : pct(v))
  return (
    <Card title="Umbrales y alertas" subtitle="Se comprueban sobre el patrimonio global.">
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-xs">
        <div>
          <dt className="text-ink-3">Máximo por activo</dt>
          <dd className="num mt-0.5 font-medium text-ink">{limit(max_asset_pct)}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Máximo invertido</dt>
          <dd className="num mt-0.5 font-medium text-ink">{limit(max_invested_pct)}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-ink-3">
        {book.global_balance.total === null
          ? 'Faltan precios para comprobar los umbrales.'
          : 'Las alertas son informativas. Solo tú puedes mover capital entre subcarteras.'}
      </p>
    </Card>
  )
}

function Content({ book, onPlan }: { book: Wealth; onPlan: OnPlan }) {
  const [search, setSearch] = useSearchParams()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [notice, setNotice] = useState('')
  const library = useQuery({ queryKey: sharedLibraryKey, queryFn: sharedPlans.library })
  const plans = library.data?.plans
  const goal = book.goals.find((g) => g.id === search.get('objetivo')) ?? null
  const balance = goal ? book.balances[goal.id] : book.global_balance
  const { currency } = book.settings
  const locked = panel !== null

  function select(id: string | null) {
    setSearch(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (id) next.set('objetivo', id)
        else next.delete('objetivo')
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  }
  function open(next: Panel) {
    setNotice('')
    setPanel(next)
  }
  function done(message: string) {
    setPanel(null)
    setNotice(message)
  }
  const cancel = () => setPanel(null)

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Ámbito" className="flex min-w-0 flex-wrap gap-2">
          <button
            type="button"
            className="pf-button"
            disabled={locked}
            aria-pressed={!goal}
            onClick={() => select(null)}
          >
            Global
          </button>
          {book.goals.map((g) => (
            <button
              key={g.id}
              type="button"
              className="pf-button"
              disabled={locked}
              aria-pressed={g.id === goal?.id}
              onClick={() => select(g.id)}
            >
              {g.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="pf-button pf-primary"
            disabled={locked || !book.goals.length}
            onClick={() => open({ form: 'movement', kind: 'deposit' })}
          >
            <Plus size={14} aria-hidden /> Movimiento
          </button>
          <button
            type="button"
            className="pf-button"
            disabled={locked}
            onClick={() => open({ form: 'goal', goal: null })}
          >
            <Plus size={14} aria-hidden /> Objetivo
          </button>
          {!book.savings && (
            <button type="button" className="pf-button" disabled={locked} onClick={() => open({ form: 'savings' })}>
              <Plus size={14} aria-hidden /> Ahorro mensual
            </button>
          )}
          <button type="button" className="pf-button" disabled={locked} onClick={() => open({ form: 'settings' })}>
            <Settings2 size={14} aria-hidden /> Configurar
          </button>
        </div>
      </div>
      <p className="text-xs text-ink-3">
        Valorado al {fmtDate(book.as_of)} · {currency} · Revisión {book.revision}
      </p>
      <p role="status" className={notice ? 'text-xs text-accent' : 'sr-only'}>
        {notice}
      </p>

      {panel?.form === 'savings' ? (
        <SavingsForm
          book={book}
          initialGoal={goal?.id ?? book.goals[0].id}
          onCancel={cancel}
          onDone={() => {
            select(null)
            done('Ahorro mensual guardado.')
          }}
        />
      ) : (
        !goal && (
          <SavingsSummary
            key={book.revision}
            book={book}
            locked={locked}
            onEdit={() => open({ form: 'savings' })}
            onDone={() => done('Calendario de ahorro actualizado.')}
          />
        )
      )}
      {panel?.form === 'settings' && (
        <SettingsForm book={book} onCancel={cancel} onDone={() => done('Configuración guardada.')} />
      )}
      {panel?.form === 'goal' && (
        <GoalForm
          book={book}
          goal={panel.goal}
          plans={plans}
          onCancel={cancel}
          onDone={(next) => {
            const created = panel.goal ? null : next.goals.find((g) => !book.goals.some((old) => old.id === g.id))
            if (created) select(created.id)
            done(created ? 'Objetivo creado.' : 'Objetivo guardado.')
          }}
        />
      )}
      {panel?.form === 'movement' && (
        <MovementForm
          book={book}
          initialGoal={goal?.id ?? book.goals[0]?.id ?? ''}
          initialKind={panel.kind}
          onCancel={cancel}
          onDone={() => done('Movimiento registrado.')}
        />
      )}

      {book.alerts.length > 0 && (
        <section aria-label="Alertas del patrimonio global">
          <Warnings items={[...new Set(book.alerts)]} />
        </section>
      )}
      <Warnings items={[...new Set([...book.warnings, ...(library.data?.warnings ?? [])])]} />
      {library.error && <ErrorState error={library.error} />}

      {!book.movements.length ? (
        <Card title="Empieza tu patrimonio" subtitle={'La moneda base es ' + currency + '.'}>
          <p className="max-w-2xl text-xs leading-relaxed text-ink-2">
            Elige la moneda antes de configurar el ahorro o registrar el primer movimiento. Después deposita efectivo o
            incorpora las posiciones que ya tienes.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="pf-button" disabled={locked} onClick={() => open({ form: 'settings' })}>
              Revisar moneda
            </button>
            <button
              type="button"
              className="pf-button"
              disabled={locked || !book.goals.length}
              onClick={() => open({ form: 'movement', kind: 'deposit' })}
            >
              Registrar depósito
            </button>
            <button
              type="button"
              className="pf-button"
              disabled={locked || !book.goals.length}
              onClick={() => open({ form: 'movement', kind: 'opening' })}
            >
              Incorporar posición
            </button>
          </div>
        </Card>
      ) : (
        balance && <Figures book={book} balance={balance} global={!goal} />
      )}

      {goal ? (
        <GoalDetail
          book={book}
          goal={goal}
          plans={plans}
          locked={locked}
          onEdit={() => open({ form: 'goal', goal })}
          onPlan={onPlan}
        />
      ) : (
        <GoalsTable book={book} plans={plans} onSelect={(id) => !locked && select(id)} />
      )}

      {book.movements.length > 0 &&
        (balance ? (
          <>
            <Evolution history={balance.history} currency={currency} rangeKey={goal?.id ?? 'global'} />
            <Exposure balance={balance} goals={book.goals} currency={currency} global={!goal} />
          </>
        ) : (
          <Warnings items={['La API no devolvió el balance de esta subcartera.']} />
        ))}
      {!goal && book.correlations.length > 0 && (
        <Card
          title="Correlación entre objetivos"
          subtitle="Rentabilidades de los días con capital en ambas subcarteras."
        >
          <div className="overflow-auto">
            <table className="pf-table">
              <thead>
                <tr>
                  <th>Objetivos</th>
                  <th>Días comunes</th>
                  <th>Correlación</th>
                </tr>
              </thead>
              <tbody>
                {book.correlations.map((r) => (
                  <tr key={r.left + r.right}>
                    <td>
                      {goalName(book.goals, r.left)} · {goalName(book.goals, r.right)}
                    </td>
                    <td>{r.observations}</td>
                    <td>{r.coefficient.toLocaleString('es-ES', { maximumFractionDigits: 3 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {!goal && <Limits book={book} />}
      <Journal
        book={book}
        goalId={goal?.id ?? null}
        locked={locked}
        onReversed={() => setNotice('Movimiento anulado.')}
      />
    </div>
  )
}

/** Body of the wealth page: the whole portfolio by default, or one goal (`?objetivo=`). */
export function WealthDashboard({ onPlan }: { onPlan: OnPlan }) {
  const q = useQuery({ queryKey: wealthKey, queryFn: wealth.read, staleTime: 0 })
  return (
    <div className="min-w-0 space-y-4">
      {q.error && <ErrorState error={q.error} />}
      {q.data ? <Content book={q.data} onPlan={onPlan} /> : !q.error && <Skeleton className="h-80" />}
    </div>
  )
}
