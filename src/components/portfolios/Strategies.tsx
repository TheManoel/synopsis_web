import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useRulesPreview, useStrategyLabCatalog } from '../../lib/api'
import { paramDefaults, paramValue } from '../../lib/strategyForm'
import { portfolios, type Binding, type Definition, type Plan } from '../../lib/portfolios'
import { Warnings } from '../ui'

export function StrategyPicker({ value, change }: { value?: Binding | null; change: (b: Binding | null) => void }) {
  const catalog = useStrategyLabCatalog()
  const choices = catalog.data?.strategies.filter((s) => s.side === 'long') ?? []
  const selected = choices.find((t) => t.id === value?.strategy_id)
  const preview = useRulesPreview(
    !value ? null : value.rules ? { rules: value.rules } : { strategy: value.strategy_id, params: value.params },
  )
  function choose(id: string) {
    const t = choices.find((t) => t.id === id)
    change(t ? { strategy_id: t.id, label: t.label, params: paramDefaults(t) } : null)
  }
  return (
    <div className="my-3 space-y-2 border-y border-line py-3 text-xs text-ink-2">
      <label className="block">
        Reglas de Strategy Lab
        <select
          className="pf-input mt-1 w-full"
          value={value?.strategy_id ?? ''}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Asignación fija</option>
          {value && !selected && <option value={value.strategy_id}>{value.label} · guardada</option>}
          {choices.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
              {t.origin === 'user' ? ' · propia' : ''}
            </option>
          ))}
        </select>
      </label>
      {catalog.error && <Warnings items={[catalog.error.message]} />}
      {catalog.data && <Warnings items={catalog.data.warnings} />}
      {value ? (
        <>
          <p>
            La regla se evalúa en cada activo por separado. El plan determina el presupuesto disponible.
          </p>
          {value.rules ? (
            <div className="space-y-1">
              <p>
                Reglas fijadas ·{' '}
                {Object.entries(value.params)
                  .map(([k, v]) => k + ' ' + v)
                  .join(' · ')}
              </p>
              {selected && (
                <button className="text-accent" onClick={() => choose(selected.id)}>
                  Cargar versión actual con parámetros predeterminados
                </button>
              )}
            </div>
          ) : (
            selected?.params.map((p) => (
              <label key={p.name} className="flex items-center justify-between gap-2" title={p.description ?? ''}>
                {p.label}
                {p.type === 'choice' ? (
                  <select
                    className="pf-input w-32"
                    value={String(value.params[p.name])}
                    onChange={(e) => change({ ...value, params: { ...value.params, [p.name]: e.target.value } })}
                  >
                    {p.choices.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="pf-input w-24"
                    type="number"
                    step="any"
                    min={p.min ?? undefined}
                    max={p.max ?? undefined}
                    value={String(value.params[p.name])}
                    onChange={(e) =>
                      change({ ...value, params: { ...value.params, [p.name]: paramValue(e.target.value, true) } })
                    }
                  />
                )}
              </label>
            ))
          )}
          {preview.error && <Warnings items={[preview.error.message]} />}
          {preview.data && !preview.isPlaceholderData && (
            <div className="space-y-1 text-[11px] leading-relaxed">
              <p>
                <strong>Entrada</strong> · {preview.data.entry_text}
              </p>
              <p>
                <strong>Salida</strong> · {preview.data.exit_text}
              </p>
            </div>
          )}
        </>
      ) : (
        <p>Compra inicial y mantenimiento entre revisiones, sin señales técnicas.</p>
      )}
      <Link to="/strategy-lab" target="_blank" rel="noreferrer" className="block text-accent">
        Crear reglas en Strategy Lab ↗
      </Link>
    </div>
  )
}

export function StrategySettings({
  plan,
  currency,
  change,
  add,
}: {
  plan: Plan
  currency: Definition['currency']
  change: (p: Plan) => void
  add: (p: Plan) => void
}) {
  const [picked, setPicked] = useState('')
  const client = useQueryClient()
  const index = useQuery({ queryKey: ['portfolio-strategies'], queryFn: portfolios.strategies, staleTime: 0 })
  const save = useMutation({
    mutationFn: portfolios.saveStrategy,
    onSuccess: (r) => {
      void client.invalidateQueries({ queryKey: ['portfolio-strategies'] })
      setPicked(r.id)
    },
  })
  const selected = index.data?.strategies.find((s) => s.id === picked)
  return (
    <details className="card space-y-3 px-3 py-3 text-xs text-ink-2">
      <summary className="cursor-pointer">
        Estrategia del plan ·{' '}
        {(plan.review_sessions ?? 63) === 0 ? 'Sin revisión' : (plan.review_sessions ?? 63) + ' sesiones'}
      </summary>
      <div className="flex flex-wrap gap-2">
        <label className="flex-1">
          Restaurar pesos
          <select
            className="pf-input mt-1 w-full"
            value={plan.review_sessions ?? 63}
            onChange={(e) => change({ ...plan, review_sessions: Number(e.target.value) })}
          >
            {[0, 21, 63, 126, 252].map((v) => (
              <option key={v} value={v}>
                {v ? v + ' sesiones' : 'Solo al inicio'}
              </option>
            ))}
          </select>
        </label>
        <label className="w-32">
          Coste por lado (pb)
          <input
            type="number"
            className="pf-input mt-1 w-full"
            min="0"
            max="200"
            step="any"
            value={plan.cost_bps ?? 5}
            onChange={(e) => change({ ...plan, cost_bps: e.target.valueAsNumber })}
          />
        </label>
      </div>
      <p>El coste se aplica a operaciones de las reglas. Las revisiones de pesos se simulan sin coste.</p>
      <button className="pf-button" disabled={save.isPending} onClick={() => save.mutate({ plan, currency })}>
        Guardar estrategia en Strategy Lab
      </button>
      {save.data && save.variables?.plan === plan && <p>Guardada · {save.data.id.slice(0, 10)}</p>}
      {(save.error || index.error) && <Warnings items={[(save.error || index.error)!.message]} />}
      {index.data && <Warnings items={index.data.warnings} />}
      <select
        aria-label="Estrategias de cartera"
        className="pf-input w-full"
        value={picked}
        onChange={(e) => setPicked(e.target.value)}
      >
        <option value="">Importar estrategia guardada…</option>
        {index.data?.strategies.map((s) => (
          <option key={s.id} value={s.id}>
            {s.plan.name} · {s.currency} · {s.id.slice(0, 8)}
          </option>
        ))}
      </select>
      {selected && (
        <button className="pf-button" onClick={() => add(selected.plan)}>
          Añadir como plan en {currency}
        </button>
      )}
      <Link className="block text-accent" target="_blank" rel="noreferrer" to="/strategy-lab/carteras">
        Estrategias e informes ↗
      </Link>
    </details>
  )
}
