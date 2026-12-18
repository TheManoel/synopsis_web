import type { ReactNode } from 'react'
import { DASH, fmtDate } from '../../lib/format'
import { useQuery } from '@tanstack/react-query'
import { sharedPlans, type SavedPlan, type SharedPlan } from '../../lib/sharedPlans'
import type { Goal, Wealth } from '../../lib/wealth'
import { WeightTable } from './WeightTable'
import { Card, Pill, ErrorState, Skeleton } from '../ui'
import { money, pct, planLabel, points, signedMoney, signedPct } from './WealthShared'

export function GoalsTable({
  book,
  plans,
  onSelect,
}: {
  book: Wealth
  plans: SavedPlan[] | undefined
  onSelect: (id: string) => void
}) {
  const { currency } = book.settings
  return (
    <Card
      title="Objetivos"
      subtitle="La contribución mide cuánto aporta cada objetivo a la rentabilidad global en puntos porcentuales."
    >
      <div className="overflow-x-auto">
        <table className="pf-table">
          <thead>
            <tr>
              <th scope="col">Subcartera y plan vigente</th>
              <th scope="col">Valor</th>
              <th scope="col">Peso</th>
              <th scope="col">Peso objetivo</th>
              <th scope="col">Desviación</th>
              <th scope="col">Resultado</th>
              <th scope="col">Rentabilidad</th>
              <th scope="col">Contribución</th>
              <th scope="col">Avance</th>
            </tr>
          </thead>
          <tbody>
            {book.goals.map((g) => {
              const b = book.balances[g.id]
              return (
                <tr key={g.id}>
                  <td>
                    <button type="button" className="font-medium text-accent" onClick={() => onSelect(g.id)}>
                      {g.name}
                      <span className="block text-left text-xs font-normal text-ink-3">
                        {g.active_plan
                          ? (plans?.find((p) => p.id === g.active_plan)?.plan.name ?? planLabel(plans, g.active_plan))
                          : 'Sin plan'}
                      </span>
                    </button>
                  </td>
                  <td>{money(b?.total, currency)}</td>
                  <td>{pct(b?.weight_pct)}</td>
                  <td>{pct(g.target_pct)}</td>
                  <td>{points(b?.deviation_pp)}</td>
                  <td>{signedMoney(b?.profit, currency)}</td>
                  <td>{signedPct(b?.return_pct)}</td>
                  <td>{points(b?.contribution_pp)}</td>
                  <td>{pct(b?.progress_pct)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-ink-3">{label}</dt>
      <dd className="num mt-0.5 font-medium text-ink">{children}</dd>
    </div>
  )
}

function PlanRow({
  id,
  active,
  plans,
  onOpen,
}: {
  id: string
  active?: boolean
  plans: SavedPlan[] | undefined
  onOpen: (plan: SharedPlan, planId: string) => void
}) {
  const saved = plans?.find((p) => p.id === id)
  return (
    <li className="flex flex-wrap items-center gap-2 border-t border-line py-2 first:border-t-0">
      <Pill tone={active ? 'accent' : 'neutral'}>{active ? 'Vigente' : 'Alternativa'}</Pill>
      <span className="min-w-0 flex-1 break-words text-ink">{planLabel(plans, id)}</span>
      <button
        type="button"
        className="pf-button"
        disabled={!saved}
        aria-label={'Abrir ' + planLabel(plans, id)}
        onClick={() => saved && onOpen(saved.plan, saved.id)}
      >
        Abrir plan
      </button>
    </li>
  )
}

function GoalWeights({ plan }: { plan: SharedPlan }) {
  const result = useQuery({
    queryKey: ['shared-distribution', plan],
    queryFn: () => sharedPlans.distribution(plan),
  })
  if (result.error) return <ErrorState error={result.error} />
  if (!result.data) return <Skeleton className="h-20" />
  return (
    <div className="mt-3 border-t border-line pt-3">
      <WeightTable data={result.data} plan={plan} />
    </div>
  )
}

export function GoalDetail({
  book,
  goal,
  plans,
  locked,
  onEdit,
  onPlan,
}: {
  book: Wealth
  goal: Goal
  plans: SavedPlan[] | undefined
  locked: boolean
  onEdit: () => void
  onPlan: (goal: Goal, plan: SharedPlan, book: Wealth, planId: string) => void
}) {
  const b = book.balances[goal.id]
  const active = plans?.find((p) => p.id === goal.active_plan)?.plan
  const open = (plan: SharedPlan, planId: string) => onPlan(goal, plan, book, planId)
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card
        title="Objetivo"
        className="min-w-0"
        actions={
          <button type="button" className="pf-button" disabled={locked} onClick={onEdit}>
            Editar objetivo
          </button>
        }
      >
        <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
          <Fact label="Horizonte">{fmtDate(goal.horizon)}</Fact>
          <Fact label="Importe objetivo">{money(goal.target, book.settings.currency)}</Fact>
          <Fact label="Avance">{pct(b?.progress_pct)}</Fact>
          <Fact label="Peso actual">{pct(b?.weight_pct)}</Fact>
          <Fact label="Peso objetivo">{pct(goal.target_pct)}</Fact>
          <Fact label="Desviación">{points(b?.deviation_pp)}</Fact>
          {book.schedule && (
            <Fact label="Ahorro mensual">
              {book.savings?.active ? money(book.schedule.split[goal.id] ?? '0', book.settings.currency) : 'En pausa'}
            </Fact>
          )}
          <Fact label="Aportación neta">{money(b.net_flow, book.settings.currency)}</Fact>
          <Fact label="Contribución global">{points(b.contribution_pp)}</Fact>
        </dl>
        <div className="mt-3 border-t border-line pt-3 text-xs">
          <span className="text-ink-3">Riesgo asumido</span>
          <p className="mt-0.5 whitespace-pre-line break-words text-ink-2">{goal.risk || DASH}</p>
        </div>
      </Card>
      <Card title="Planes" subtitle="Un solo plan vigente. Las alternativas sirven para comparar." className="min-w-0">
        <fieldset className="min-w-0" disabled={locked}>
          <ul className="text-xs">
            {goal.active_plan ? (
              <PlanRow id={goal.active_plan} active plans={plans} onOpen={open} />
            ) : (
              <li className="py-2 text-ink-3">Sin plan vigente. Elígelo en «Editar objetivo».</li>
            )}
            {goal.alternatives.map((id) => (
              <PlanRow key={id} id={id} plans={plans} onOpen={open} />
            ))}
          </ul>
        </fieldset>
        {active && <GoalWeights plan={active} />}
      </Card>
    </div>
  )
}
