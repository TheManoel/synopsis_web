import { useState } from 'react'
import { readKey } from '../../lib/accountInput'
import type { SavedPlan } from '../../lib/sharedPlans'
import type { Goal, Movement, Settings, Wealth } from '../../lib/wealth'
import { DecimalField, Field, FormCard, InstrumentField } from './WealthFields'
import {
  changeProblem,
  hasAsset,
  isTrade,
  kindLabel,
  madridToday,
  planLabel,
  uniquePlans,
  unitsText,
  useWealthChange,
} from './WealthShared'

type FormProps = { book: Wealth; onDone: (next: Wealth) => void; onCancel: () => void }

const positive = (v: string) => Number(v) > 0
const BAD_KEY = 'Escribe la clave como TICKER@MIC o elige el activo en el buscador.'

export function SettingsForm({ book, onDone, onCancel }: FormProps) {
  const [draft, setDraft] = useState<Settings>(book.settings)
  const [issue, setIssue] = useState<string | null>(null)
  const save = useWealthChange(book, onDone)
  const locked = book.movements.length > 0 || !!book.savings
  const patch = (p: Partial<Settings>) => setDraft((d) => ({ ...d, ...p }))

  function submit() {
    save.reset()
    const text = draft.benchmark?.trim()
    const benchmark = text ? readKey(text) : null
    if (text && !benchmark) return setIssue(BAD_KEY)
    setIssue(null)
    save.mutate({ settings: { ...draft, benchmark } })
  }

  return (
    <FormCard
      title="Configuración del patrimonio"
      subtitle="La moneda base, la referencia y los umbrales se aplican a todo el patrimonio."
      submit="Guardar configuración"
      pending={save.isPending}
      problem={issue ?? (save.error && changeProblem(save.error))}
      onSubmit={submit}
      onCancel={onCancel}
    >
      <Field
        label="Moneda base"
        hint={
          locked
            ? 'Fijada por los movimientos o el ahorro mensual.'
            : 'Se fija al registrar movimientos o configurar el ahorro.'
        }
      >
        <select
          className="pf-input mt-1 w-full"
          disabled={locked}
          value={draft.currency}
          onChange={(e) => patch({ currency: e.target.value as Settings['currency'] })}
        >
          <option>EUR</option>
          <option>USD</option>
        </select>
      </Field>
      <DecimalField
        label="Máximo por activo (%)"
        hint="Opcional. Vacío, sin umbral."
        max={100}
        value={draft.max_asset_pct ?? ''}
        onChange={(v) => patch({ max_asset_pct: v || null })}
      />
      <DecimalField
        label="Máximo invertido (%)"
        hint="Opcional. Vacío, sin umbral."
        max={100}
        value={draft.max_invested_pct ?? ''}
        onChange={(v) => patch({ max_invested_pct: v || null })}
      />
      <InstrumentField
        label="Referencia (opcional)"
        value={draft.benchmark ?? ''}
        onChange={(benchmark) => patch({ benchmark })}
      />
    </FormCard>
  )
}

export function GoalForm({
  book,
  goal,
  plans,
  onDone,
  onCancel,
}: FormProps & { goal: Goal | null; plans: SavedPlan[] | undefined }) {
  const [draft, setDraft] = useState<Omit<Goal, 'id'> & { id: string | null }>(
    goal ?? {
      id: null,
      name: '',
      horizon: null,
      target: null,
      risk: '',
      target_pct: null,
      active_plan: null,
      alternatives: [],
    },
  )
  const [issue, setIssue] = useState<string | null>(null)
  const save = useWealthChange(book, onDone)
  const patch = (p: Partial<Goal>) => setDraft((d) => ({ ...d, ...p }))
  // Ids the goal already uses stay selectable even if the library no longer has them.
  const ids = [
    ...new Set([
      ...uniquePlans(plans ?? []).map((p) => p.id),
      ...(goal?.active_plan ? [goal.active_plan] : []),
      ...(goal?.alternatives ?? []),
    ]),
  ]
  const others = ids.filter((id) => id !== draft.active_plan)

  function submit() {
    save.reset()
    const name = draft.name.trim()
    if (!name) return setIssue('Indica el nombre del objetivo.')
    if (draft.target && !positive(draft.target)) return setIssue('El importe objetivo debe ser mayor que cero.')
    setIssue(null)
    const alternatives = [...new Set(draft.alternatives)].filter((id) => id !== draft.active_plan)
    save.mutate({ goal: { ...draft, name, risk: draft.risk.trim(), alternatives } })
  }

  return (
    <FormCard
      title={goal ? 'Editar ' + goal.name : 'Nuevo objetivo'}
      subtitle="Cada objetivo tiene su propia subcartera, con efectivo y posiciones separados."
      submit={goal ? 'Guardar objetivo' : 'Crear objetivo'}
      pending={save.isPending}
      problem={issue ?? (save.error && changeProblem(save.error))}
      onSubmit={submit}
      onCancel={onCancel}
    >
      <Field label="Nombre">
        <input
          className="pf-input mt-1 w-full"
          required
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </Field>
      <Field label="Horizonte (opcional)">
        <input
          className="pf-input mt-1 w-full"
          type="date"
          value={draft.horizon ?? ''}
          onChange={(e) => patch({ horizon: e.target.value || null })}
        />
      </Field>
      <DecimalField
        label={'Importe objetivo (' + book.settings.currency + ', opcional)'}
        value={draft.target ?? ''}
        onChange={(v) => patch({ target: v || null })}
      />
      <DecimalField
        label="Peso objetivo (%, opcional)"
        hint="Sobre el patrimonio global."
        max={100}
        value={draft.target_pct ?? ''}
        onChange={(v) => patch({ target_pct: v || null })}
      />
      <Field label="Riesgo asumido" className="sm:col-span-2">
        <textarea
          className="pf-input mt-1 w-full"
          rows={3}
          placeholder="Qué pérdida aceptas y en qué condiciones cambiarías el plan"
          value={draft.risk}
          onChange={(e) => patch({ risk: e.target.value })}
        />
      </Field>
      <div className="min-w-0 space-y-3 sm:col-span-2">
        <Field label="Plan vigente (opcional)">
          <select
            className="pf-input mt-1 w-full"
            value={draft.active_plan ?? ''}
            onChange={(e) => {
              const active_plan = e.target.value || null
              patch({ active_plan, alternatives: draft.alternatives.filter((id) => id !== active_plan) })
            }}
          >
            <option value="">Sin plan vigente</option>
            {ids.map((id) => (
              <option key={id} value={id}>
                {planLabel(plans, id)}
              </option>
            ))}
          </select>
        </Field>
        <div role="group" aria-label="Planes alternativos">
          <span>Alternativas</span>
          {others.length ? (
            <div className="mt-1 max-h-40 space-y-1 overflow-y-auto">
              {others.map((id) => (
                <label key={id} className="flex items-center gap-2 py-0.5">
                  <input
                    type="checkbox"
                    checked={draft.alternatives.includes(id)}
                    onChange={(e) =>
                      patch({
                        alternatives: e.target.checked
                          ? [...draft.alternatives, id]
                          : draft.alternatives.filter((x) => x !== id),
                      })
                    }
                  />
                  <span className="min-w-0 break-words">{planLabel(plans, id)}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-ink-3">
              {plans ? 'No hay otros planes guardados.' : 'Los planes guardados no están disponibles todavía.'}
            </p>
          )}
        </div>
      </div>
    </FormCard>
  )
}

const KINDS: Movement['kind'][] = ['deposit', 'withdraw', 'income', 'transfer', 'buy', 'sell', 'opening']
const kindHint: Record<Movement['kind'], string> = {
  deposit: 'Efectivo que entra en la subcartera desde fuera del patrimonio.',
  withdraw: 'Efectivo que sale del patrimonio.',
  income: 'Efectivo cobrado, como intereses o dividendos.',
  transfer: 'Efectivo que pasa de una subcartera a otra.',
  buy: 'Se paga con el efectivo de la subcartera.',
  sell: 'El efectivo obtenido se queda en la subcartera.',
  opening: 'Incorpora una posición que ya tenías. Se valora al cierre de la fecha indicada.',
}

export function MovementForm({
  book,
  initialGoal,
  initialKind,
  onDone,
  onCancel,
}: FormProps & { initialGoal: string; initialKind: Movement['kind'] }) {
  const [kind, setKind] = useState(initialKind)
  const [goal, setGoal] = useState(initialGoal)
  const [destination, setDestination] = useState('')
  const [day, setDay] = useState(madridToday)
  const [amount, setAmount] = useState('')
  const [key, setKey] = useState('')
  const [units, setUnits] = useState('')
  const [price, setPrice] = useState('')
  const [fee, setFee] = useState('')
  const [issue, setIssue] = useState<string | null>(null)
  const save = useWealthChange(book, onDone)
  const { currency } = book.settings
  const asset = hasAsset(kind)
  const trade = isTrade(kind)
  const held = kind === 'sell' ? book.balances[goal]?.positions.find((p) => p.key === readKey(key))?.units : undefined

  function problem(): string | null {
    if (!goal) return 'Elige la subcartera.'
    if (!day) return 'Indica la fecha.'
    if (day > madridToday()) return 'La fecha no puede ser futura.'
    if (!asset) {
      if (!positive(amount)) return 'El importe debe ser mayor que cero.'
      if (kind === 'transfer' && (!destination || destination === goal)) return 'Elige otra subcartera de destino.'
      return null
    }
    if (!readKey(key)) return BAD_KEY
    if (!positive(units)) return 'Las unidades deben ser mayores que cero.'
    if (trade && !positive(price)) return 'El precio debe ser mayor que cero.'
    if (trade && Number(fee) < 0) return 'La comisión no puede ser negativa.'
    return null
  }

  function submit() {
    save.reset()
    const found = problem()
    setIssue(found)
    if (found) return
    // Only the fields of this kind travel. The rest are left out.
    const movement: Movement = { day, kind, goal }
    if (asset) {
      movement.key = readKey(key)
      movement.units = units
      if (trade) {
        movement.price = price
        if (positive(fee)) movement.fee = fee
      }
    } else {
      movement.amount = amount
      if (kind === 'transfer') movement.destination = destination
    }
    save.mutate({ movement })
  }

  return (
    <FormCard
      title="Registrar movimiento"
      subtitle={kindHint[kind]}
      submit={'Registrar ' + kindLabel[kind].toLowerCase()}
      pending={save.isPending}
      problem={issue ?? (save.error && changeProblem(save.error))}
      onSubmit={submit}
      onCancel={onCancel}
    >
      <Field label="Tipo">
        <select
          className="pf-input mt-1 w-full"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as Movement['kind'])
            setIssue(null)
            save.reset()
          }}
        >
          {KINDS.map((k) => (
            <option key={k} value={k} disabled={k === 'transfer' && book.goals.length < 2}>
              {kindLabel[k]}
              {k === 'transfer' && book.goals.length < 2 ? ' · requiere dos objetivos' : ''}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Fecha">
        <input
          className="pf-input mt-1 w-full"
          type="date"
          required
          max={madridToday()}
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </Field>
      <Field label={kind === 'transfer' ? 'Subcartera de origen' : 'Subcartera'}>
        <select
          className="pf-input mt-1 w-full"
          value={goal}
          onChange={(e) => {
            setGoal(e.target.value)
            if (e.target.value === destination) setDestination('')
          }}
        >
          {book.goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </Field>
      {kind === 'transfer' && (
        <Field label="Subcartera de destino">
          <select
            className="pf-input mt-1 w-full"
            required
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          >
            <option value="">Elegir…</option>
            {book.goals
              .filter((g) => g.id !== goal)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
          </select>
        </Field>
      )}
      {asset ? (
        <>
          <InstrumentField label="Activo" required value={key} onChange={setKey} />
          <DecimalField
            label="Unidades"
            required
            hint={held === undefined ? undefined : 'En la subcartera ahora: ' + unitsText(held)}
            value={units}
            onChange={setUnits}
          />
          {trade && (
            <>
              <DecimalField
                label={'Precio por unidad (' + currency + ')'}
                required
                hint="En la moneda base, aunque el activo cotice en otra."
                value={price}
                onChange={setPrice}
              />
              <DecimalField label={'Comisión (' + currency + ', opcional)'} value={fee} onChange={setFee} />
            </>
          )}
        </>
      ) : (
        <DecimalField label={'Importe (' + currency + ')'} required value={amount} onChange={setAmount} />
      )}
    </FormCard>
  )
}
