import { Link } from 'react-router'
import { useRulesPreview, useStrategyLabCatalog } from '../../lib/api'
import { paramDefaults, paramValue } from '../../lib/strategyForm'
import type { Binding } from '../../lib/portfolios'
import { Warnings } from '../ui'

export function StrategyPicker({
  value,
  change,
  ranking,
  rank,
}: {
  value?: Binding | null
  change: (b: Binding | null) => void
  ranking: boolean
  rank: () => void
}) {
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
        Estrategia
        <select
          className="pf-input mt-1 w-full"
          value={ranking ? '__rank__' : (value?.strategy_id ?? '')}
          onChange={(e) => (e.target.value === '__rank__' ? rank() : choose(e.target.value))}
        >
          <option value="">Asignación fija</option>
          <option value="__rank__">Ranking de precio o selección de acciones USA</option>
          <optgroup label="Reglas de Strategy Lab">
            {value && !selected && <option value={value.strategy_id}>{value.label} · guardada</option>}
            {choices.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
                {t.origin === 'user' ? ' · propia' : ''}
              </option>
            ))}
          </optgroup>
        </select>
      </label>
      {catalog.error && <Warnings items={[catalog.error.message]} />}
      {catalog.data && <Warnings items={catalog.data.warnings} />}
      {ranking ? null : value ? (
        <>
          <p>La regla se evalúa en cada activo por separado. El plan determina el presupuesto disponible.</p>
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
