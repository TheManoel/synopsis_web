import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import {
  accountIssues,
  asFill,
  dayAfter,
  emptyAccount,
  eventLabel,
  fromPortfolio,
  newEvent,
  readKey,
  type AccountEvent,
  type AccountInput,
  type InitialLot,
} from '../../lib/accountInput'
import { fmtDate } from '../../lib/format'
import { portfolios } from '../../lib/portfolios'
import type { SharedPlan } from '../../lib/sharedPlans'
import { SymbolSearch } from '../symbols/SymbolSearch'
import { ErrorState, Pill, Segmented, Skeleton, Warnings } from '../ui'
import '../../pages/portfolios.css'

type Currency = 'EUR' | 'USD'

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
const count = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many)

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="p-1 text-ink-3 hover:text-down"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      <Trash2 size={14} />
    </button>
  )
}

function Amount({
  label,
  name,
  value,
  onChange,
}: {
  label: string
  /** Says which row the box belongs to. */
  name?: string
  value: number
  onChange: (v: number) => void
}) {
  return (
    <label className="min-w-24 flex-1">
      {label}
      <input
        className="pf-input mt-1 w-full text-right"
        type="number"
        min="0"
        step="any"
        aria-label={name ? label + ' · ' + name : undefined}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  )
}

/** The sign is chosen by name, so nobody has to remember which way a minus goes. */
function Signed({
  label,
  sides,
  value,
  onChange,
}: {
  label: string
  sides: [positive: string, negative: string]
  value: number
  onChange: (v: number) => void
}) {
  // An empty or zero amount has no sign of its own.
  const [chosen, setChosen] = useState(1)
  const side = value > 0 ? 1 : value < 0 ? -1 : chosen
  return (
    <>
      <label className="min-w-24 flex-1">
        Sentido
        <select
          className="pf-input mt-1 w-full"
          value={side}
          onChange={(e) => {
            const next = Number(e.target.value)
            setChosen(next)
            if (value) onChange(next * Math.abs(value))
          }}
        >
          <option value={1}>{sides[0]}</option>
          <option value={-1}>{sides[1]}</option>
        </select>
      </label>
      <Amount
        label={label}
        value={Math.abs(value)}
        onChange={(v) => {
          const next = v < 0 ? -1 : side
          setChosen(next)
          onChange(next * Math.abs(v))
        }}
      />
    </>
  )
}

function Participation({
  name,
  value,
  active,
  onChange,
}: {
  name: string
  value: string | null
  active: string[]
  onChange: (v: string | null) => void
}) {
  // Options carry their position: a participation may have any name, even an empty one while it is edited.
  const index = value === null ? -1 : active.indexOf(value)
  return (
    <label className="min-w-36 flex-[2]">
      Estrategia
      <select
        className="pf-input mt-1 w-full"
        aria-label={'Estrategia · ' + name}
        value={value !== null && index < 0 ? 'missing' : index}
        onChange={(e) => onChange(active[Number(e.target.value)] ?? null)}
      >
        <option value={-1}>Sin atribuir</option>
        {value !== null && index < 0 && (
          <option value="missing" disabled>
            {value} · no activa
          </option>
        )}
        {active.map((a, i) => (
          <option key={i} value={i}>
            {a}
          </option>
        ))}
      </select>
    </label>
  )
}

function PickInstrument({ onPick }: { onPick: (key: string) => void }) {
  const [text, setText] = useState('')
  const key = readKey(text)
  function add() {
    if (!key) return
    onPick(key)
    setText('')
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-48 flex-[2]">
        <SymbolSearch placeholder="Buscar activo…" onPick={(hit) => onPick(hit.key)} />
      </div>
      <div className="flex min-w-44 flex-1 gap-2">
        <input
          className="pf-input min-w-0 flex-1"
          aria-label="Clave manual TICKER@MIC"
          placeholder="o TICKER@MIC"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            add()
          }}
        />
        <button type="button" className="pf-button" disabled={!key} onClick={add}>
          Añadir
        </button>
      </div>
    </div>
  )
}

/** Photo saved in /carteras. The date usually matches an older revision, so any of them can be chosen. */
function SavedPhoto({
  start,
  currency,
  onUse,
}: {
  start: string
  currency: Currency
  onUse: (photo: Pick<AccountInput, 'cash' | 'positions'>) => void
}) {
  const library = useQuery({ queryKey: ['portfolios'], queryFn: portfolios.list, staleTime: 0 })
  const [picked, setPicked] = useState<{ id: string; revision: number } | null>(null)
  const saved = useQuery({
    queryKey: ['portfolio-photo', picked?.id, picked?.revision],
    queryFn: () => portfolios.read(picked!.id, picked!.revision),
    enabled: !!picked,
  })
  const entries = library.data?.entries ?? []
  const latest = entries.find((e) => e.id === picked?.id)?.revision ?? 0
  const photo = saved.data && fromPortfolio(saved.data.portfolio, start, currency)

  if (library.error) return <ErrorState error={library.error} />
  if (!library.data) return <Skeleton className="h-10" />
  return (
    <div className="space-y-2">
      <Warnings items={library.data.warnings} />
      <div className="flex flex-wrap gap-2">
        <select
          className="pf-input min-w-40 flex-1"
          aria-label="Cartera guardada"
          value={picked?.id ?? ''}
          onChange={(e) => {
            const entry = entries.find((x) => x.id === e.target.value)
            setPicked(entry ? { id: entry.id, revision: entry.revision } : null)
          }}
        >
          <option value="">{entries.length ? 'Cartera guardada…' : 'Sin carteras guardadas'}</option>
          {entries.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        {picked && (
          <select
            className="pf-input"
            aria-label="Revisión de la cartera"
            value={picked.revision}
            onChange={(e) => setPicked({ ...picked, revision: Number(e.target.value) })}
          >
            {Array.from({ length: latest }, (_, i) => (
              <option key={i} value={i + 1}>
                v{i + 1}
              </option>
            ))}
          </select>
        )}
      </div>
      {saved.error && <ErrorState error={saved.error} />}
      {saved.isLoading && <Skeleton className="h-8" />}
      {photo &&
        (photo.problem !== null ? (
          <Warnings items={[photo.problem]} />
        ) : (
          <button
            type="button"
            className="pf-button"
            onClick={() => onUse({ cash: photo.cash, positions: photo.positions })}
          >
            Usar {count(photo.positions.length, 'posición', 'posiciones')} y el efectivo
          </button>
        ))}
    </div>
  )
}

function EventRow({
  value,
  start,
  currency,
  active,
  change,
  remove,
}: {
  value: AccountEvent
  start: string
  currency: Currency
  active: string[]
  change: (e: AccountEvent) => void
  remove: () => void
}) {
  const { kind, key } = value
  const patch = (p: Partial<AccountEvent>) => change({ ...value, ...p })
  const name = [eventLabel[kind], key].filter(Boolean).join(' · ')
  return (
    <div className="space-y-2 border-t border-line py-3 first:border-t-0">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={kind === 'pending' ? 'warn' : 'neutral'}>{eventLabel[kind]}</Pill>
        {key && (
          <>
            <span className="min-w-0 truncate font-medium text-ink">{key}</span>
            <button type="button" className="text-accent" onClick={() => patch({ key: null })}>
              Cambiar
            </button>
          </>
        )}
        <span className="ml-auto flex items-center gap-2">
          {kind === 'pending' && (
            <button
              type="button"
              className="text-accent"
              title="Pasa a ejecución. Completa la fecha, el precio y el coste."
              onClick={() => change(asFill(value))}
            >
              Marcar ejecutada
            </button>
          )}
          <Remove label={(kind === 'pending' ? 'Cancelada, quitar ' : 'Quitar ') + name} onClick={remove} />
        </span>
      </div>
      {kind !== 'flow' && !key && <PickInstrument onPick={(k) => patch({ key: k })} />}
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-32 flex-1">
          {kind === 'pending' ? 'Enviada' : 'Fecha'}
          <input
            className="pf-input mt-1 w-full"
            type="date"
            min={kind === 'pending' ? start : dayAfter(start)}
            max={today()}
            value={value.day}
            onChange={(e) => patch({ day: e.target.value })}
          />
        </label>
        {kind === 'flow' ? (
          <Signed
            label={'Importe (' + currency + ')'}
            sides={['Aportar', 'Retirar']}
            value={value.amount}
            onChange={(amount) => patch({ amount })}
          />
        ) : (
          <Signed
            label="Unidades"
            sides={['Comprar', 'Vender']}
            value={value.units}
            onChange={(units) => patch({ units })}
          />
        )}
        {kind === 'fill' && (
          <>
            <Amount
              label={'Precio (' + currency + ')'}
              value={value.price}
              onChange={(price) => patch({ price })}
            />
            <Amount
              label={'Coste total (' + currency + ')'}
              value={value.cost}
              onChange={(cost) => patch({ cost })}
            />
          </>
        )}
        {kind !== 'flow' && (
          <Participation
            name={name}
            value={value.assignment}
            active={active}
            onChange={(assignment) => patch({ assignment })}
          />
        )}
      </div>
    </div>
  )
}

function AccountForm({
  value,
  onChange,
  active,
  start,
  currency,
}: {
  value: AccountInput
  onChange: (value: AccountInput) => void
  active: string[]
  start: string
  currency: Currency
}) {
  const [csv, setCsv] = useState('')
  const parse = useMutation({ mutationFn: portfolios.parse })
  const csvPhoto = parse.data && fromPortfolio({ currency, as_of: start, positions: parse.data }, start, currency)
  const [browsing, setBrowsing] = useState(false)
  const { positions, events, mode } = value
  const observed = mode === 'observed'
  const patch = (p: Partial<AccountInput>) => onChange({ ...value, ...p })
  const changeLot = (i: number, p: Partial<InitialLot>) =>
    patch({ positions: positions.map((lot, j) => (j === i ? { ...lot, ...p } : lot)) })
  const add = (kind: AccountEvent['kind']) => patch({ events: [...events, newEvent(kind, '')] })

  function setMode(next: AccountInput['mode']) {
    if (next === mode) return
    const flows = events.filter((e) => e.kind === 'flow')
    const lost = events.length - flows.length
    if (next === 'simulation' && lost) {
      const what = count(lost, 'ejecución u orden pendiente', 'ejecuciones y órdenes pendientes')
      if (!window.confirm(`La simulación solo admite flujos de caja. Se quitarán ${what}. ¿Continuar?`)) return
      patch({ mode: next, events: flows })
    } else patch({ mode: next })
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Segmented
          size="sm"
          label="Qué ocurre después de la foto"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'simulation', label: 'Simular el plan' },
            { value: 'observed', label: 'Seguir la cuenta real' },
          ]}
        />
        <p className="leading-relaxed text-ink-3">
          {observed
            ? 'Solo cuentan los movimientos que declares. El plan no opera y propone al último cierre.'
            : 'A partir de la foto se operan las decisiones del plan. Puedes añadir aportaciones y retiradas.'}
        </p>
      </div>

      <section className="space-y-2 border-t border-line pt-3">
        <h4 className="font-medium text-ink">Foto al cierre del {fmtDate(value.as_of)}</h4>
        <p className="text-ink-3">
          Sustituye al capital inicial del formulario. Se valora con los cierres de ese día.
        </p>
        <details className="mt-4 border-t border-line pt-3 text-xs">
          <summary className="cursor-pointer text-ink-2">Importar CSV</summary>
          <p className="my-2 text-ink-3">
            Una línea por símbolo, con punto decimal. Al reemplazar se pierden las atribuciones anteriores. Asigna
            cada activo a su estrategia después de importar.
          </p>
          <input
            className="w-full"
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (file) {
                setCsv(await file.text())
                parse.reset()
              }
            }}
          />
          <textarea
            className="pf-input my-2 w-full"
            rows={4}
            value={csv}
            placeholder={'key,units\nSPY@XASE,12.5\nCASH@EUR,3000'}
            onChange={(e) => {
              setCsv(e.target.value)
              parse.reset()
            }}
          />
          <button className="pf-button" disabled={!csv || parse.isPending} onClick={() => parse.mutate(csv)}>
            Revisar CSV
          </button>
          {parse.error && <Warnings items={[parse.error.message]} />}
          {parse.data && parse.variables === csv && (
            <div className="mt-3 space-y-2">
              <div className="max-h-44 overflow-y-auto">
                {parse.data.map((p) => (
                  <div key={p.key}>
                    {p.key} · {p.units}
                  </div>
                ))}
              </div>
              {csvPhoto?.problem && <Warnings items={[csvPhoto.problem]} />}
              <button
                disabled={csvPhoto?.problem !== null}
                className="pf-button"
                onClick={() => {
                  if (csvPhoto?.problem !== null) return
                  patch({ positions: csvPhoto.positions, cash: csvPhoto.cash, as_of: start })
                  parse.reset()
                  setCsv('')
                }}
              >
                Reemplazar foto con {parse.data.length} posiciones
              </button>
            </div>
          )}
        </details>
        <details onToggle={(e) => setBrowsing(e.currentTarget.open)}>
          <summary className="cursor-pointer">Precargar una foto archivada</summary>
          <div className="mt-2">
            {browsing && (
              <SavedPhoto
                start={start}
                currency={currency}
                onUse={(photo) => {
                  const filled = positions.length > 0 || value.cash > 0
                  if (
                    filled &&
                    !window.confirm('Se reemplazarán el efectivo y las posiciones de la foto. ¿Continuar?')
                  )
                    return
                  patch({ ...photo, as_of: start })
                }}
              />
            )}
          </div>
        </details>
        <div className="flex">
          <Amount label={'Efectivo (' + currency + ')'} value={value.cash} onChange={(cash) => patch({ cash })} />
        </div>
        {positions.map((lot, i) => (
          <div key={i} className="border-t border-line pt-2">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-medium text-ink">{lot.key}</span>
              <Remove
                label={'Quitar ' + lot.key}
                onClick={() => patch({ positions: positions.filter((_, j) => j !== i) })}
              />
            </div>
            <div className="mt-1 flex flex-wrap gap-2">
              <Amount
                label="Unidades"
                name={lot.key}
                value={lot.units}
                onChange={(units) => changeLot(i, { units })}
              />
              <Participation
                name={lot.key}
                value={lot.assignment}
                active={active}
                onChange={(assignment) => changeLot(i, { assignment })}
              />
            </div>
          </div>
        ))}
        <PickInstrument
          onPick={(key) => patch({ positions: [...positions, { key, units: NaN, assignment: null }] })}
        />
        <p className="text-ink-3">Si dos participaciones comparten un activo, añádelo una vez por cada una.</p>
      </section>

      <section className="space-y-2 border-t border-line pt-3">
        <h4 className="font-medium text-ink">{observed ? 'Diario de movimientos' : 'Aportaciones y retiradas'}</h4>
        {!events.length && <p className="text-ink-3">Sin movimientos posteriores a la foto.</p>}
        {events.map((e) => (
          <EventRow
            key={e.id}
            value={e}
            start={value.as_of}
            currency={currency}
            active={active}
            change={(next) => patch({ events: events.map((x) => (x.id === e.id ? next : x)) })}
            remove={() => patch({ events: events.filter((x) => x.id !== e.id) })}
          />
        ))}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="pf-button" onClick={() => add('flow')}>
            <Plus size={14} /> Flujo de caja
          </button>
          {observed && (
            <>
              <button type="button" className="pf-button" onClick={() => add('fill')}>
                <Plus size={14} /> Ejecución
              </button>
              <button type="button" className="pf-button" onClick={() => add('pending')}>
                <Plus size={14} /> Orden pendiente
              </button>
            </>
          )}
        </div>
        {observed && (
          <p className="leading-relaxed text-ink-3">
            Cuando una orden pendiente se ejecute, márcala como ejecutada. Si se cancela, quítala. En una ejecución
            parcial, reduce sus unidades y añade aparte lo ejecutado.
          </p>
        )}
      </section>
    </div>
  )
}

/** Optional starting photo and journal of the account. Without them the study starts in cash. */
export function AccountEditor({
  value,
  onChange,
  plan,
  start,
  currency,
}: {
  value: AccountInput | null
  onChange: (value: AccountInput | null) => void
  plan: SharedPlan
  start: string
  currency: Currency
}) {
  // Amounts carry no currency of their own, so a change of base would reinterpret them in silence.
  const [typedIn, setTypedIn] = useState(currency)
  const active = plan.assignments.filter((a) => a.active).map((a) => a.name)
  const issues = value ? accountIssues(value, start, active) : []
  const otherCurrency = !!value && typedIn !== currency

  function discard() {
    const filled = value && (value.cash > 0 || value.positions.length || value.events.length)
    if (!filled || window.confirm('Se perderán la foto y sus movimientos. ¿Continuar?')) onChange(null)
  }

  return (
    <details className="card min-w-0 text-xs text-ink-2">
      <summary className="cursor-pointer px-4 py-3.5">
        <span className="text-[13px] font-semibold text-ink">Posiciones iniciales y movimientos</span>{' '}
        {issues.length || otherCurrency ? (
          <Pill tone="warn">Revisar</Pill>
        ) : (
          <Pill>{value ? 'Con foto' : 'Opcional'}</Pill>
        )}
        <span className="mt-1 block text-ink-3">
          {value
            ? [
                fmtDate(value.as_of),
                count(value.positions.length, 'posición', 'posiciones'),
                count(value.events.length, 'movimiento', 'movimientos'),
                value.mode === 'observed' ? 'cuenta real' : 'simulación',
              ].join(' · ')
            : 'Ahora se empieza en efectivo con el capital del formulario.'}
        </span>
      </summary>
      <div className="space-y-4 border-t border-line p-4">
        {value ? (
          <>
            <AccountForm value={value} onChange={onChange} active={active} start={start} currency={currency} />
            <Warnings items={issues} />
            {value.as_of !== start && start && (
              <button type="button" className="pf-button" onClick={() => onChange({ ...value, as_of: start })}>
                La foto corresponde al {fmtDate(start)}
              </button>
            )}
            {otherCurrency && (
              <div className="space-y-2">
                <Warnings
                  items={[
                    `Los importes se escribieron en ${typedIn} y ahora se leen en ${currency}. No se convierten.`,
                  ]}
                />
                <button type="button" className="pf-button" onClick={() => setTypedIn(currency)}>
                  Importes revisados en {currency}
                </button>
              </div>
            )}
            <button type="button" className="text-ink-3 hover:text-down" onClick={discard}>
              Quitar foto y movimientos
            </button>
          </>
        ) : (
          <>
            <p className="leading-relaxed">
              Parte de lo que tenías al cierre del primer día y, si quieres, registra lo ocurrido después.
            </p>
            <button
              type="button"
              className="pf-button"
              disabled={!start}
              onClick={() => {
                setTypedIn(currency)
                onChange(emptyAccount(start))
              }}
            >
              <Plus size={14} /> Empezar con una foto del {fmtDate(start)}
            </button>
          </>
        )}
      </div>
    </details>
  )
}
