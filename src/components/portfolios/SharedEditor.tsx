import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { useStrategyLabCatalog, useLabUniverses } from '../../lib/api'
import { type Binding } from '../../lib/portfolios'
import {
  emptyStrategy,
  setups,
  overlays,
  emptyPlan,
  withStrategy,
  rulesLabel,
  targetsLabel,
  sharedLibraryKey,
  sharedPlans,
  type Assignment,
  type SharedPlan,
  type Strategy,
  type Version,
} from '../../lib/sharedPlans'
import { paramDefaults } from '../../lib/strategyForm'
import { SymbolSearch } from '../symbols/SymbolSearch'
import { Card, ErrorState, Warnings } from '../ui'
import { StrategyPicker } from './Strategies'
import '../../pages/portfolios.css'

import { StrategyLibrary } from './StrategyLibrary'
import { WeightTable } from './WeightTable'

const short = (id: string) => id.slice(0, 8)
function IconButton({
  label,
  danger,
  onClick,
  children,
}: {
  label: string
  danger?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={'p-1 text-ink-3 ' + (danger ? 'hover:text-down' : 'hover:text-accent')}
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** An emptied box holds NaN, which travels as null and is refused by the core. */
function NumberField({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string
  hint?: string
  value: number
  min: number
  max: number
  step?: number | 'any'
  onChange: (v: number) => void
}) {
  return (
    <label className="min-w-28 flex-1" title={hint}>
      {label}
      <input
        className="pf-input mt-1 w-full"
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  )
}

function PercentInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <span className="inline-flex items-center gap-1">
      <input
        className="pf-input w-20 text-right"
        type="number"
        min="0"
        max="100"
        step="any"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      %
    </span>
  )
}

function StrategyDraft({
  value,
  editing,
  pending,
  error,
  change,
  save,
  discard,
}: {
  value: Strategy
  editing: boolean
  pending: boolean
  error: Error | null
  change: (s: Strategy) => void
  save: (add: boolean) => void
  discard: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const catalog = useStrategyLabCatalog()
  const { binding, targets, ranking } = value
  const equity = ranking?.equity
  const universes = useLabUniverses()
  const template = catalog.data?.strategies.find((t) => t.id === binding?.strategy_id)
  const patch = (p: Partial<Strategy>) => change({ ...value, ...p })
  const addTarget = (key: string) =>
    !targets.some((t) => t.key === key) &&
    patch({ targets: [...targets, { key, weight_pct: targets.length ? '0' : '100' }] })

  /** Frozen rules accept no parameters: go back to the catalog's, keeping the values that still exist. */
  function unfreeze(frozen: Binding) {
    if (!template) return
    const names = new Set(template.params.map((p) => p.name))
    const kept = Object.fromEntries(Object.entries(frozen.params).filter(([name]) => names.has(name)))
    patch({
      binding: {
        strategy_id: template.id,
        label: template.label,
        params: { ...paramDefaults(template), ...kept },
        rules: null,
      },
    })
  }

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        if (!pending) discard()
      }}
      className="m-auto max-h-[92dvh] w-[min(94vw,640px)] rounded-xl bg-surface text-ink backdrop:bg-black/50"
      aria-label="Definir estrategia"
    >
      <Card
        title={editing ? 'Editar estrategia del plan' : 'Nueva estrategia'}
        subtitle="Se guarda una versión en la biblioteca. Los demás planes e informes conservan su versión."
      >
        <fieldset disabled={pending} className="min-w-0 space-y-3 text-xs text-ink-2">
          <div className="flex flex-wrap gap-2">
            <label className="min-w-40 flex-[2]">
              Nombre de la estrategia
              <input
                className="pf-input mt-1 w-full"
                placeholder="Ej. Núcleo 60/20/20"
                maxLength={80}
                value={value.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            {(binding || ranking) && (
              <NumberField
                label="Evaluar cada (sesiones)"
                hint="De 1 a 252 sesiones"
                min={1}
                max={252}
                value={value.evaluate_every}
                onChange={(evaluate_every) => patch({ evaluate_every })}
              />
            )}
          </div>
          <label className="block">
            Tesis · opcional
            <textarea
              className="pf-input mt-1 w-full"
              rows={2}
              maxLength={500}
              value={value.thesis}
              onChange={(e) => patch({ thesis: e.target.value })}
            />
          </label>
          <StrategyPicker
            value={binding}
            ranking={!!ranking}
            rank={() =>
              patch({
                ranking: {
                  size: 1,
                  keep: 1,
                  lookback: 63,
                  universe: null,
                  candidates: targets.map((t) => t.key).filter((k) => !k.startsWith('CASH@')),
                },
                binding: null,
                targets: [],
              })
            }
            change={(binding) =>
              patch({
                binding,
                ranking: null,
                evaluate_every: binding ? value.evaluate_every : 1,
                targets: ranking
                  ? ranking.candidates.map((key, i) => ({ key, weight_pct: i === 0 ? '100' : '0' }))
                  : targets,
              })
            }
          />
          {ranking ? (
            <div className="space-y-3">
              <label className="block">
                Método de selección
                <select
                  className="pf-input mt-1 w-full"
                  value={equity?.setup ?? ''}
                  onChange={(e) => {
                    const setup = e.target.value as keyof typeof setups | ''
                    patch({
                      ranking: {
                        ...ranking,
                        universe: setup ? 'SPX500' : ranking.universe,
                        equity: setup
                          ? {
                              relative_strength: true,
                              rotation: true,
                              breadth: true,
                              macro: true,
                              ...equity,
                              setup,
                            }
                          : null,
                      },
                    })
                  }}
                >
                  <option value="">Variación del precio en moneda base</option>
                  {Object.entries(setups).map(([id, name]) => (
                    <option key={id} value={id}>
                      Acciones USA · {name}
                    </option>
                  ))}
                </select>
              </label>
              {equity ? (
                <div className="space-y-2 leading-relaxed">
                  <p>
                    Se ordenan por rendimiento en USD las acciones sobre su SMA50. Para entrar se exige
                    rendimiento positivo y SMA50 sobre SMA150. Al perder la media de 50, la pertenencia o el
                    puesto de permanencia, se vende en la siguiente apertura tras la evaluación.
                  </p>
                  {equity.setup === 'pullback' && <p>El cierre sube y recupera la SMA21 desde abajo.</p>}
                  {equity.setup === 'breakout' && (
                    <p>
                      El cierre cruza el techo conocido ayer. Se toman los dos máximos confirmados más altos
                      de 63 sesiones, con tres barras a cada lado y distancia máxima del 1 %. El techo es su
                      media más el 1 % del máximo más alto.
                    </p>
                  )}
                  {(Object.keys(overlays) as (keyof typeof overlays)[]).map((field) => (
                    <label key={field} className="flex items-start gap-2">
                      <input
                        className="mt-1"
                        type="checkbox"
                        checked={equity[field]}
                        onChange={(e) =>
                          patch({
                            ranking: {
                              ...ranking,
                              equity: { ...equity, [field]: e.target.checked },
                            },
                          })
                        }
                      />
                      {overlays[field]}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="leading-relaxed">
                  Ordena de mayor a menor la variación de precio en moneda base durante la ventana. Por
                  ejemplo, con SPY y QQQ, una posición y permanencia hasta el puesto 1, se invierte todo el
                  presupuesto en el que más ha subido o menos ha caído. Con 63 sesiones de ventana, se esperan
                  63 sesiones antes de decidir.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <NumberField
                  label="Ventana (sesiones)"
                  min={1}
                  max={1260}
                  value={ranking.lookback}
                  onChange={(lookback) => patch({ ranking: { ...ranking, lookback } })}
                />
                <NumberField
                  label="N.º de posiciones"
                  min={1}
                  max={350}
                  value={ranking.size}
                  onChange={(size) =>
                    patch({ ranking: { ...ranking, size, keep: size > ranking.keep ? size : ranking.keep } })
                  }
                />
                <NumberField
                  label="Conservar hasta puesto"
                  min={1}
                  max={350}
                  value={ranking.keep}
                  onChange={(keep) => patch({ ranking: { ...ranking, keep } })}
                />
              </div>
              <label className="block">
                Filtro de pertenencia histórica
                <select
                  className="pf-input mt-1 w-full"
                  disabled={!!equity}
                  value={ranking.universe ?? ''}
                  onChange={(e) => patch({ ranking: { ...ranking, universe: e.target.value || null } })}
                >
                  <option value="">Todos los candidatos de la lista</option>
                  {universes.data?.universes.map((u) => (
                    <option key={u.code} value={u.code}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </label>
              {universes.error && <ErrorState error={universes.error} />}
              <p>
                Añade los candidatos abajo. El filtro solo restringe esa lista. El puesto de permanencia debe
                estar entre el número de posiciones y el de candidatos. Primero se conservan los que cumplen y
                después se cubren vacantes. Cada plaza pesa lo mismo y las libres quedan en caja.
              </p>
              <div className="flex flex-wrap gap-2">
                {ranking.candidates.map((k, i) => (
                  <button
                    type="button"
                    className="pf-button"
                    key={i}
                    onClick={() =>
                      patch({
                        ranking: { ...ranking, candidates: ranking.candidates.filter((_, j) => i !== j) },
                      })
                    }
                  >
                    {k} ×
                  </button>
                ))}
              </div>
              <SymbolSearch
                placeholder="Añadir candidato…"
                onPick={(hit) =>
                  !ranking.candidates.includes(hit.key) &&
                  patch({ ranking: { ...ranking, candidates: [...ranking.candidates, hit.key] } })
                }
              />
            </div>
          ) : (
            <>
              {binding?.rules && template && (
                <button type="button" className="text-accent" onClick={() => unfreeze(binding)}>
                  Editar parámetros con las reglas actuales del catálogo
                </button>
              )}
              <div>
                <p className="mb-2 text-ink-3">
                  Activos y pesos dentro de la estrategia · total requerido 100 %
                </p>
                {targets.map((t, i) => (
                  <div key={i} className="my-1 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate">{t.key}</span>
                    <PercentInput
                      label={'Peso interno de ' + t.key}
                      value={t.weight_pct}
                      onChange={(weight_pct) =>
                        patch({
                          targets: targets.map((item, j) => (j === i ? { ...item, weight_pct } : item)),
                        })
                      }
                    />
                    <IconButton
                      danger
                      label={'Quitar ' + t.key}
                      onClick={() => patch({ targets: targets.filter((_, j) => j !== i) })}
                    >
                      <Trash2 size={14} />
                    </IconButton>
                  </div>
                ))}
                <div className="mt-2 space-y-2">
                  <SymbolSearch placeholder="Añadir activo…" onPick={(hit) => addTarget(hit.key)} />
                  <div className="flex flex-wrap gap-3 text-accent">
                    {['EUR', 'USD'].map((c) => (
                      <button type="button" key={c} onClick={() => addTarget('CASH@' + c)}>
                        + Efectivo {c}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
          {error && <Warnings items={[error.message]} />}
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <button type="button" className="pf-button pf-primary" onClick={() => save(true)}>
              <Plus size={14} />{' '}
              {pending
                ? 'Guardando…'
                : editing
                  ? 'Guardar y actualizar en el plan'
                  : 'Guardar y añadir al plan'}
            </button>
            {!editing && (
              <button type="button" className="pf-button" onClick={() => save(false)}>
                Solo guardar en biblioteca
              </button>
            )}
            <button type="button" className="pf-button" onClick={discard}>
              Descartar
            </button>
          </div>
        </fieldset>
      </Card>
    </dialog>
  )
}

type Draft = { strategy: Strategy; index?: number }
export function SharedEditor({
  plan,
  onChange,
  initialStrategy,
  onDraftClosed,
}: {
  plan: SharedPlan
  onChange: (p: SharedPlan, rename?: { from: string; to: string }) => void
  initialStrategy?: Strategy
  onDraftClosed: () => void
}) {
  const client = useQueryClient()
  const library = useQuery({ queryKey: sharedLibraryKey, queryFn: sharedPlans.library, staleTime: 0 })
  const [draft, setDraft] = useState<Draft | null>(() =>
    initialStrategy ? { strategy: initialStrategy } : null,
  )
  const [picked, setPicked] = useState('')
  const [ready, setReady] = useState(plan)
  useEffect(() => {
    const timer = setTimeout(() => setReady(plan), 180)
    return () => clearTimeout(timer)
  }, [plan])
  const { assignments } = plan
  const versions = library.data?.strategies ?? []
  const plans = library.data?.plans ?? []
  const example = plans.find((p) => p.id === library.data?.example_id)
  const selected = plans.find((p) => p.id === picked)
  const distribution = useQuery({
    queryKey: ['shared-distribution', ready],
    queryFn: () => sharedPlans.distribution(ready),
    enabled: ready === plan && !!assignments.length,
    retry: false,
    gcTime: 0,
  })
  const weights = ready === plan ? distribution.data : undefined
  const patch = (p: Partial<SharedPlan>) => onChange({ ...plan, ...p })
  const refresh = () => client.invalidateQueries({ queryKey: sharedLibraryKey })
  const change = (i: number, p: Partial<Assignment>) =>
    patch({ assignments: assignments.map((a, j) => (j === i ? { ...a, ...p } : a)) })
  const append = (v: Version) => onChange(withStrategy(plan, v, weights?.reserve_pct))
  const saveStrategy = useMutation({
    mutationFn: ({ strategy, index, add }: Draft & { add: boolean }) => {
      if (
        add &&
        assignments.some(
          (a, i) => i !== index && a.name.trim().toLowerCase() === strategy.name.trim().toLowerCase(),
        )
      )
        throw new Error('Ese nombre ya está en el plan. Edita la estrategia existente o elige otro nombre.')
      return sharedPlans.saveStrategy({ ...strategy, name: strategy.name.trim() })
    },
    onSuccess: (v, { index, add }) => {
      if (index !== undefined) {
        const name = v.strategy.name
        onChange(
          {
            ...plan,
            assignments: assignments.map((a, j) => (index === j ? { ...a, version: v.id, name } : a)),
          },
          { from: assignments[index].name, to: name },
        )
      } else if (add) append(v)
      onDraftClosed()
      setDraft(null)
      void refresh()
    },
  })
  const savePlan = useMutation({
    mutationFn: sharedPlans.savePlan,
    onSuccess: (saved) => {
      setPicked(saved.id)
      void refresh()
    },
  })
  const edit = (strategy: Strategy, index?: number) => {
    saveStrategy.reset()
    setDraft({ strategy, index })
  }
  function load(p: SharedPlan) {
    if (
      assignments.length &&
      !plans.some((saved) => JSON.stringify(saved.plan) === JSON.stringify(plan)) &&
      !window.confirm('Se reemplazará el plan sin guardar. ¿Continuar?')
    )
      return
    setPicked('')
    onChange({
      ...p,
      assignments: p.assignments.map((a) => ({
        ...a,
        name: versions.find((v) => v.id === a.version)?.strategy.name ?? a.name,
      })),
    })
  }
  return (
    <div className="min-w-0 space-y-3">
      <Card
        title="Plan"
        actions={
          <>
            <button type="button" className="pf-button" onClick={() => load(emptyPlan())}>
              Nuevo plan
            </button>
            <button
              type="button"
              className="pf-button pf-primary"
              disabled={savePlan.isPending || !assignments.length}
              onClick={() => savePlan.mutate(plan)}
            >
              <Save size={14} /> Guardar plan
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-ink-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-36 flex-1">
              Nombre del plan
              <input
                className="pf-input mt-1 w-full"
                value={plan.name}
                maxLength={80}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label className="min-w-36 flex-1">
              Planes disponibles
              <select
                className="pf-input mt-1 w-full"
                value={picked}
                onChange={(e) => setPicked(e.target.value)}
              >
                <option value="">Seleccionar plan…</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.plan.name} ·{' '}
                    {p.plan.assignments
                      .filter((a) => a.active)
                      .map((a) => a.budget_pct + ' %')
                      .join(' + ')}{' '}
                    · {short(p.id)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="pf-button"
              disabled={!selected}
              onClick={() => selected && load(selected.plan)}
            >
              Cargar
            </button>
          </div>
          {savePlan.error && <ErrorState error={savePlan.error} />}
          {savePlan.data && savePlan.variables === plan && (
            <p role="status">Versión guardada · {short(savePlan.data.id)}</p>
          )}
        </div>
      </Card>
      <Card
        title="Estrategias del plan"
        actions={
          <button type="button" className="pf-button pf-primary" onClick={() => edit(emptyStrategy())}>
            <Plus size={14} /> Nueva estrategia
          </button>
        }
      >
        {!assignments.length && (
          <div className="rounded-lg bg-surface-2 p-4 text-xs leading-relaxed text-ink-2">
            <p>
              Añade una estrategia de la biblioteca o crea una nueva. La primera recibe el 100 % del capital.
            </p>
            {example && (
              <button type="button" className="pf-button mt-3" onClick={() => load(example.plan)}>
                Probar ejemplo 80/20 · Núcleo y Nasdaq 100
              </button>
            )}
          </div>
        )}
        {assignments.map((a, i) => {
          const v = versions.find((v) => v.id === a.version)
          const alternatives = versions.filter((v) => v.strategy.name === a.name)
          return (
            <div key={i} className="space-y-3 border-b border-line py-3 text-xs text-ink-2 first:pt-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-36 flex-1">
                  <strong className="text-sm text-ink">{v?.strategy.name ?? a.name}</strong>
                  {v && (
                    <p className="mt-1 break-words text-ink-3">
                      {rulesLabel(v.strategy)} · {targetsLabel(v.strategy)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  className="pf-button"
                  disabled={!v}
                  onClick={() => v && edit(v.strategy, i)}
                >
                  <Pencil size={14} /> Editar
                </button>
                <button
                  type="button"
                  className="pf-button hover:text-down"
                  onClick={() => patch({ assignments: assignments.filter((_, j) => i !== j) })}
                >
                  <Trash2 size={14} /> Quitar del plan
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-4 accent-accent"
                    checked={a.active}
                    onChange={(e) => change(i, { active: e.target.checked })}
                  />
                  Activa
                </label>
                <label className="inline-flex items-center gap-2">
                  Presupuesto{' '}
                  <PercentInput
                    label={'Presupuesto de ' + a.name}
                    value={a.budget_pct}
                    onChange={(budget_pct) => change(i, { budget_pct })}
                  />
                </label>
                <label className="inline-flex items-center gap-2">
                  Prioridad
                  <input
                    className="pf-input w-20"
                    type="number"
                    min={1}
                    max={10000}
                    value={Number.isFinite(a.priority) ? a.priority : ''}
                    onChange={(e) => change(i, { priority: e.target.valueAsNumber })}
                  />
                </label>
              </div>
              {alternatives.length > 1 && (
                <label className="block">
                  Versión de {a.name}
                  <select
                    className="pf-input ml-2 max-w-full"
                    value={a.version}
                    onChange={(e) => change(i, { version: e.target.value })}
                  >
                    {alternatives.map((alt) => (
                      <option key={alt.id} value={alt.id}>
                        {rulesLabel(alt.strategy)} · {targetsLabel(alt.strategy)} · {short(alt.id)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!a.active && (
                <p className="text-warn">Inactiva. Ajusta el presupuesto y marca Activa para incluirla.</p>
              )}
            </div>
          )
        })}
        {!!assignments.length && (
          <div className="mt-4">
            {weights && <WeightTable data={weights} />}
            {ready === plan && distribution.error && <ErrorState error={distribution.error} />}
          </div>
        )}
      </Card>
      {saveStrategy.data && !saveStrategy.variables?.add && (
        <p role="status" className="text-xs text-ink-2">
          Guardada en la biblioteca · {saveStrategy.data.strategy.name}
        </p>
      )}
      <StrategyLibrary
        assigned={assignments.map((a) => a.name.trim().toLowerCase())}
        add={append}
        copy={(v) => edit({ ...v.strategy, name: v.strategy.name.slice(0, 74) + ' copia' })}
      />
      <Card title="Revisión y límites del plan">
        <div className="space-y-3 text-xs text-ink-2">
          <div className="flex flex-wrap items-end gap-2">
            <label
              className="min-w-28 flex-1"
              title="Exposición máxima a un mismo activo sumando todas las estrategias"
            >
              Máximo por activo (%)
              <input
                className="pf-input mt-1 w-full"
                type="number"
                min="0"
                max="100"
                step="any"
                value={plan.max_asset_pct}
                onChange={(e) => patch({ max_asset_pct: e.target.value })}
              />
            </label>
            <NumberField
              label="Máximo de posiciones"
              hint="De 1 a 350"
              min={1}
              max={350}
              value={plan.max_positions}
              onChange={(max_positions) => patch({ max_positions })}
            />
            <NumberField
              label="Revisión (sesiones)"
              hint="De 0 a 252. Con 0 no hay revisión periódica"
              min={0}
              max={252}
              value={plan.review_sessions}
              onChange={(review_sessions) => patch({ review_sessions })}
            />
            <NumberField
              label="Coste por lado (pb)"
              hint="De 0 a 200 pb"
              min={0}
              max={200}
              step="any"
              value={plan.cost_bps}
              onChange={(cost_bps) => patch({ cost_bps })}
            />
          </div>
          <p>
            La revisión restaura los pesos internos y los presupuestos. Con 0, los pesos fluctúan entre
            operaciones. Si falta caja, se financian primero las compras con menor número de prioridad. Los
            empates se resuelven por nombre y, en asignaciones fijas, por clave de activo.
          </p>
        </div>
      </Card>
      {draft && (
        <StrategyDraft
          editing={draft.index !== undefined}
          value={draft.strategy}
          pending={saveStrategy.isPending}
          error={saveStrategy.error}
          change={(strategy) => setDraft({ ...draft, strategy })}
          save={(add) => saveStrategy.mutate({ ...draft, add })}
          discard={() => {
            onDraftClosed()
            setDraft(null)
          }}
        />
      )}
    </div>
  )
}
