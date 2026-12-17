import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Plus, Save, Trash2 } from 'lucide-react'
import { useStrategyLabCatalog, useLabUniverses } from '../../lib/api'
import { portfolios, type Binding } from '../../lib/portfolios'
import {
  emptyStrategy,
  freeName,
  sharedLibraryKey,
  sharedPlans,
  type Assignment,
  type SharedPlan,
  type Strategy,
  type Version,
} from '../../lib/sharedPlans'
import { paramDefaults } from '../../lib/strategyForm'
import { SymbolSearch } from '../symbols/SymbolSearch'
import { Card, ErrorState, Skeleton, Warnings } from '../ui'
import { StrategyPicker } from './Strategies'
import '../../pages/portfolios.css'

const short = (id: string) => id.slice(0, 8)
const versionLabel = (v: Version) => v.strategy.name + ' · ' + short(v.id)
const rulesLabel = (s: Strategy) =>
  s.ranking ? 'Ranking de precio' : s.binding ? s.binding.label || s.binding.strategy_id : 'Asignación fija'
const targetsLabel = (s: Strategy) =>
  s.ranking
    ? s.ranking.candidates.join(' · ')
    : s.targets.map((t) => t.key.split('@')[0] + ' ' + t.weight_pct + ' %').join(' · ')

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

function PercentInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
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
  pending,
  error,
  change,
  save,
  discard,
}: {
  value: Strategy
  pending: boolean
  error: Error | null
  change: (s: Strategy) => void
  save: (add: boolean) => void
  discard: () => void
}) {
  const catalog = useStrategyLabCatalog()
  const { binding, targets, ranking } = value
  const universes = useLabUniverses()
  const template = catalog.data?.strategies.find((t) => t.id === binding?.strategy_id)
  const patch = (p: Partial<Strategy>) => change({ ...value, ...p })
  const addTarget = (key: string) => patch({ targets: [...targets, { key, weight_pct: targets.length ? '0' : '100' }] })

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
    <Card title="Nueva versión de estrategia" subtitle="Las versiones guardadas y los planes que las usan no cambian.">
      <fieldset disabled={pending} className="min-w-0 space-y-3 text-xs text-ink-2">
        <div className="flex flex-wrap gap-2">
          <label className="min-w-40 flex-[2]">
            Nombre
            <input
              className="pf-input mt-1 w-full"
              maxLength={80}
              value={value.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <NumberField
            label="Evaluar cada (sesiones)"
            hint="De 1 a 252 sesiones"
            min={1}
            max={252}
            value={value.evaluate_every}
            onChange={(evaluate_every) => patch({ evaluate_every })}
          />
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
        <label className="block">
          Método
          <select
            className="pf-input mt-1 w-full"
            value={ranking ? 'rank' : 'rules'}
            onChange={(e) => {
              if (e.target.value === 'rank')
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
              else patch({ ranking: null, targets: ranking?.candidates.map((key) => ({ key, weight_pct: '0' })) ?? [] })
            }}
          >
            <option value="rules">Asignación fija o reglas de Strategy Lab</option>
            <option value="rank">Ranking de variación del precio</option>
          </select>
        </label>
        {ranking ? (
          <div className="space-y-3">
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
                onChange={(size) => patch({ ranking: { ...ranking, size } })}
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
              En cada evaluación se ordenan los candidatos elegibles y se reparten a partes iguales los puestos. La
              ventana se forma dentro del periodo simulado.
            </p>
            <div className="flex flex-wrap gap-2">
              {ranking.candidates.map((k, i) => (
                <button
                  type="button"
                  className="pf-button"
                  key={i}
                  onClick={() =>
                    patch({ ranking: { ...ranking, candidates: ranking.candidates.filter((_, j) => i !== j) } })
                  }
                >
                  {k} ×
                </button>
              ))}
            </div>
            <SymbolSearch
              placeholder="Añadir candidato…"
              onPick={(hit) => patch({ ranking: { ...ranking, candidates: [...ranking.candidates, hit.key] } })}
            />
          </div>
        ) : (
          <>
            <StrategyPicker value={binding} change={(b) => patch({ binding: b })} />
            {binding?.rules && template && (
              <button type="button" className="text-accent" onClick={() => unfreeze(binding)}>
                Editar parámetros con las reglas actuales del catálogo
              </button>
            )}
            <div>
              <p className="mb-2 text-ink-3">Activos y pesos dentro de la estrategia · total requerido 100 %</p>
              {targets.map((t, i) => (
                <div key={i} className="my-1 flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{t.key}</span>
                  <PercentInput
                    label={'Peso interno de ' + t.key}
                    value={t.weight_pct}
                    onChange={(weight_pct) =>
                      patch({ targets: targets.map((item, j) => (j === i ? { ...item, weight_pct } : item)) })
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
            <Plus size={14} /> {pending ? 'Guardando…' : 'Guardar y añadir al plan'}
          </button>
          <button type="button" className="pf-button" onClick={() => save(false)}>
            Solo guardar
          </button>
          <button type="button" className="pf-button" onClick={discard}>
            Descartar
          </button>
        </div>
      </fieldset>
    </Card>
  )
}

function AssignmentRow({
  value,
  versions,
  settled,
  change,
  duplicate,
  variant,
  remove,
}: {
  value: Assignment
  versions: Version[]
  /** The library is loaded and up to date, so an unknown version is really missing. */
  settled: boolean
  change: (p: Partial<Assignment>) => void
  duplicate: () => void
  variant: (s: Strategy) => void
  remove: () => void
}) {
  const version = versions.find((v) => v.id === value.version)
  return (
    <div className="space-y-2 border-t border-line py-3 text-xs text-ink-2 first:border-t-0 first:pt-0">
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          aria-label={'Activar ' + value.name}
          checked={value.active}
          onChange={(e) => change({ active: e.target.checked })}
        />
        <input
          className="pf-input min-w-0 flex-1 font-medium"
          aria-label="Nombre de la participación"
          title="Identifica esta participación y no se puede repetir en el plan"
          maxLength={80}
          value={value.name}
          onChange={(e) => change({ name: e.target.value })}
        />
        <IconButton label={'Duplicar ' + value.name} onClick={duplicate}>
          <Copy size={14} />
        </IconButton>
        <IconButton danger label={'Quitar ' + value.name} onClick={remove}>
          <Trash2 size={14} />
        </IconButton>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2">
          Presupuesto
          <PercentInput
            label={'Presupuesto de ' + value.name}
            value={value.budget_pct}
            onChange={(budget_pct) => change({ budget_pct })}
          />
        </label>
        <label className="flex items-center gap-2" title="1 se atiende primero">
          Prioridad
          <input
            className="pf-input w-18 text-right"
            type="number"
            min="1"
            max="10000"
            step="1"
            value={Number.isFinite(value.priority) ? value.priority : ''}
            onChange={(e) => change({ priority: e.target.valueAsNumber })}
          />
        </label>
        <select
          className="pf-input min-w-40 flex-1"
          aria-label={'Versión de estrategia de ' + value.name}
          value={value.version}
          onChange={(e) => change({ version: e.target.value })}
        >
          {!version && <option value={value.version}>Versión {short(value.version)}</option>}
          {versions.map((v) => (
            <option key={v.id} value={v.id}>
              {versionLabel(v)}
            </option>
          ))}
        </select>
      </div>
      {version ? (
        <p className="text-ink-3">
          {rulesLabel(version.strategy)} · {targetsLabel(version.strategy)}{' '}
          <button type="button" className="text-accent" onClick={() => variant(version.strategy)}>
            Crear variante
          </button>
        </p>
      ) : (
        settled && <Warnings items={[`La versión ${short(value.version)} no está en la biblioteca.`]} />
      )}
    </div>
  )
}

export function SharedEditor({ plan, onChange }: { plan: SharedPlan; onChange: (p: SharedPlan) => void }) {
  const client = useQueryClient()
  const library = useQuery({ queryKey: sharedLibraryKey, queryFn: sharedPlans.library, staleTime: 0 })
  const classic = useQuery({ queryKey: ['portfolio-strategies'], queryFn: portfolios.strategies, staleTime: 0 })
  const [draft, setDraft] = useState<Strategy | null>(null)
  const [pickedPlan, setPickedPlan] = useState('')
  const [pickedClassic, setPickedClassic] = useState('')

  const versions = library.data?.strategies ?? []
  const { assignments } = plan
  const patch = (p: Partial<SharedPlan>) => onChange({ ...plan, ...p })
  const refresh = () => client.invalidateQueries({ queryKey: sharedLibraryKey })

  const append = (a: Omit<Assignment, 'priority'>) =>
    patch({
      assignments: [
        ...assignments,
        {
          ...a,
          name: freeName(
            a.name,
            assignments.map((x) => x.name),
          ),
          priority: Math.max(0, ...assignments.map((x) => x.priority || 0)) + 1,
        },
      ],
    })
  const addVersion = (v: Version) => append({ name: v.strategy.name, version: v.id, budget_pct: '10', active: true })

  const saveStrategy = useMutation({
    mutationFn: (v: { strategy: Strategy; add: boolean }) => sharedPlans.saveStrategy(v.strategy),
    onSuccess: (version, { add }) => {
      if (add) addVersion(version)
      setDraft(null)
      void refresh()
    },
  })
  const savePlan = useMutation({
    mutationFn: sharedPlans.savePlan,
    onSuccess: (saved) => {
      setPickedPlan(saved.id)
      void refresh()
    },
  })
  const importPlan = useMutation({
    mutationFn: sharedPlans.importPlan,
    onSuccess: (saved) => {
      onChange(saved.plan)
      setPickedPlan(saved.id)
      void refresh()
    },
  })

  function edit(strategy: Strategy) {
    saveStrategy.reset()
    setDraft(strategy)
  }
  const duplicate = (s: Strategy) => edit({ ...s, name: s.name.slice(0, 74) + ' copia' })

  const savedPlan = library.data?.plans.find((p) => p.id === pickedPlan)
  const classicPlan = classic.data?.strategies.find((s) => s.id === pickedClassic)

  return (
    <div className="min-w-0 space-y-3">
      {library.error && <ErrorState error={library.error} />}
      {library.data && <Warnings items={library.data.warnings} />}

      <Card
        title="Plan"
        subtitle="Reparto del capital entre estrategias y límites comunes."
        actions={
          <button
            type="button"
            className="pf-button pf-primary"
            disabled={savePlan.isPending}
            onClick={() => savePlan.mutate(plan)}
          >
            <Save size={14} /> {savePlan.isPending ? 'Guardando…' : 'Guardar plan'}
          </button>
        }
      >
        <div className="space-y-3 text-xs text-ink-2">
          <label className="block">
            Nombre
            <input
              className="pf-input mt-1 w-full font-medium"
              maxLength={80}
              value={plan.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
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
          {savePlan.error && <Warnings items={[savePlan.error.message]} />}
          {savePlan.data && savePlan.variables === plan && <p role="status">Guardado · {short(savePlan.data.id)}</p>}

          <details className="border-t border-line pt-3">
            <summary className="cursor-pointer">Cargar o importar un plan</summary>
            <p className="my-2 text-ink-3">Sustituye el plan en edición. Guárdalo antes si quieres conservarlo.</p>
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <select
                  className="pf-input min-w-40 flex-1"
                  aria-label="Planes guardados"
                  value={savedPlan ? pickedPlan : ''}
                  onChange={(e) => setPickedPlan(e.target.value)}
                >
                  <option value="">
                    {library.data && !library.data.plans.length ? 'Sin planes guardados' : 'Plan guardado…'}
                  </option>
                  {library.data?.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.plan.name} · {short(p.id)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="pf-button"
                  disabled={!savedPlan}
                  onClick={() => savedPlan && onChange(savedPlan.plan)}
                >
                  Cargar
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  className="pf-input min-w-40 flex-1"
                  aria-label="Planes clásicos con cestas"
                  value={pickedClassic}
                  onChange={(e) => setPickedClassic(e.target.value)}
                >
                  <option value="">
                    {classic.data && !classic.data.strategies.length
                      ? 'Sin planes clásicos'
                      : 'Plan clásico con cestas…'}
                  </option>
                  {classic.data?.strategies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.plan.name} · {s.currency} · {short(s.id)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="pf-button"
                  disabled={!classicPlan || importPlan.isPending}
                  onClick={() => classicPlan && importPlan.mutate(classicPlan.plan)}
                >
                  {importPlan.isPending ? 'Importando…' : 'Importar'}
                </button>
              </div>
              <p className="text-ink-3">
                Al importar, cada cesta pasa a ser una estrategia con su presupuesto. El plan clásico y sus informes
                quedan intactos.
              </p>
            </div>
          </details>
          {importPlan.error && <Warnings items={[importPlan.error.message]} />}
          {classic.error && <Warnings items={['Planes clásicos no disponibles. ' + classic.error.message]} />}
          {classic.data && <Warnings items={classic.data.warnings} />}
        </div>
      </Card>

      <Card
        title="Estrategias del plan"
        subtitle="La prioridad 1 se atiende primero. El presupuesto sin asignar queda en efectivo."
      >
        {!assignments.length && (
          <p className="text-xs text-ink-3">Añade una estrategia de la biblioteca o crea una nueva.</p>
        )}
        {assignments.map((a, i) => (
          <AssignmentRow
            key={i}
            value={a}
            versions={versions}
            settled={library.isSuccess && !library.isFetching}
            change={(p) => patch({ assignments: assignments.map((x, j) => (j === i ? { ...x, ...p } : x)) })}
            duplicate={() => append({ ...a, active: false })}
            variant={duplicate}
            remove={() => patch({ assignments: assignments.filter((_, j) => j !== i) })}
          />
        ))}
      </Card>

      {draft ? (
        <StrategyDraft
          value={draft}
          pending={saveStrategy.isPending}
          error={saveStrategy.error}
          change={setDraft}
          save={(add) => saveStrategy.mutate({ strategy: draft, add })}
          discard={() => setDraft(null)}
        />
      ) : (
        <Card
          title="Biblioteca de estrategias"
          subtitle="Cada versión es fija. Duplícala para cambiar reglas, activos o pesos."
          actions={
            <button type="button" className="pf-button" onClick={() => edit(emptyStrategy())}>
              <Plus size={14} /> Nueva estrategia
            </button>
          }
        >
          {saveStrategy.data && (
            <p role="status" className="mb-2 text-xs text-ink-2">
              Guardada · {versionLabel(saveStrategy.data)}
            </p>
          )}
          {library.isPending && <Skeleton className="h-20" />}
          {library.data && !versions.length && <p className="text-xs text-ink-3">Aún no hay estrategias guardadas.</p>}
          <div className="scroll-thin max-h-80 overflow-y-auto">
            {versions.map((v) => (
              <div key={v.id} className="flex items-center gap-2 border-t border-line py-2 text-xs first:border-t-0">
                <div className="min-w-0 flex-1" title={v.strategy.thesis || undefined}>
                  <p className="truncate font-medium text-ink">{versionLabel(v)}</p>
                  <p className="truncate text-ink-3">
                    {rulesLabel(v.strategy)} · {targetsLabel(v.strategy)}
                  </p>
                </div>
                <IconButton label={'Duplicar y editar ' + v.strategy.name} onClick={() => duplicate(v.strategy)}>
                  <Copy size={14} />
                </IconButton>
                <button type="button" className="pf-button" onClick={() => addVersion(v)}>
                  Añadir
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
