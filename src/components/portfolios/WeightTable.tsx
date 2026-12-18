import { fmtNum } from '../../lib/format'
import type { Distribution, SharedPlan } from '../../lib/sharedPlans'

export function WeightTable({ data, plan }: { data: Distribution; plan?: SharedPlan }) {
  const budgets = new Map(plan?.assignments.map((a) => [a.name, a.budget_pct]))
  return (
    <div className="text-xs text-ink-2">
      <div className="flex flex-wrap justify-between gap-2 font-medium">
        <span>Presupuesto asignado · {fmtNum(Number(data.allocated_pct))} %</span>
        <span>Reserva sin asignar · {fmtNum(Number(data.reserve_pct))} %</span>
      </div>
      <div className="overflow-auto scroll-thin">
        <table className="pf-table">
          <thead>
            <tr>
              <th>Estrategia</th>
              <th>Activo</th>
              <th>Peso interno</th>
              <th>Del plan</th>
            </tr>
          </thead>
          <tbody>
            {data.allocations.map((w) => (
              <tr key={w.name + '|' + w.key}>
                <td>
                  {w.name}
                  {budgets.has(w.name) && (
                    <span className="ml-1 text-ink-3">· {fmtNum(Number(budgets.get(w.name)))} %</span>
                  )}
                </td>
                <td>
                  {w.key ?? 'Por puesto'}
                  {w.slots > 1 && ' × ' + w.slots}
                </td>
                <td>{fmtNum(Number(w.internal_pct))} %</td>
                <td className="font-semibold text-ink">{fmtNum(Number(w.portfolio_pct))} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-ink-3">Presupuesto × peso interno antes de señales, límites y costes.</p>
    </div>
  )
}
